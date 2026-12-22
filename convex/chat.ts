import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { play } from "./daily";
import { answerQuestion } from "./lib/apology";
import { modelReady } from "./lib/gemini";
import { type Reply, readReply } from "./lib/replies";
import { duration, HELP, quoteLine, siteUrl, where, whyText } from "./lib/words";
import { limits } from "./limits";
import { happen, latestApology } from "./model";
import { photon, say } from "./photon";

/** The text of one incoming message, whichever app it came from. */
function textOf(message: unknown): string {
  const m = (message ?? {}) as { content?: { type?: string; text?: unknown; reaction?: unknown }; platform?: unknown };
  // A thumbs-up on the apology is an answer too.
  if (m.content?.type === "reaction" && typeof m.content.reaction === "string") return { "👍": "👍", "❤️": "❤️", "❤": "❤️", "👎": "👎" }[m.content.reaction] ?? "";
  return m.content?.type === "text" && typeof m.content.text === "string" ? m.content.text : "";
}

/** Photon calls this once per message, after checking the webhook's signature. */
export const respond = internalMutation({
  args: { spaceId: v.string(), turnId: v.string(), messages: v.array(v.any()), carried: v.array(v.any()) },
  returns: v.null(),
  handler: async (ctx, { spaceId, turnId, messages }) => {
    const done = () => photon.completeTurn(ctx, { spaceId, turnId });
    const text = messages.map(textOf).filter(Boolean).join("\n").trim();
    // Any other emoji is just an emoji.
    if (!text && messages.length > 0 && messages.every((m) => (m as { content?: { type?: string } } | null)?.content?.type === "reaction")) {
      await done();
      return null;
    }
    if (!(await limits.limit(ctx, "chatMessage", { key: spaceId })).ok) {
      await done();
      return null;
    }
    const space = await photon.getSpace(ctx, { spaceId });
    // A group would let anyone in it forgive on someone else's behalf.
    if (space?.kind === "group") {
      await say(ctx, spaceId, "I only do this one to one. Message me directly.", turnId);
      await done();
      return null;
    }

    let chat = await ctx.db.query("chats").withIndex("by_space", (q) => q.eq("spaceId", spaceId)).unique();
    if (chat) await ctx.db.patch(chat._id, { lastMessageAt: Date.now() });

    const reply: Reply = text ? readReply(text) : { kind: "help" };
    const linked = Boolean(chat?.userId ?? chat?.visitorId);
    // The question asked last is the one a bare "yes" answers.
    const mineLast = chat?.currentIncidentId ? await latestApology(ctx, chat.currentIncidentId) : null;
    const game = reply.kind === "start" && reply.code && !reply.code.startsWith("play-") ? null : await play(ctx, spaceId, text, reply, linked, mineLast?._creationTime ?? 0);
    if (game) {
      await say(ctx, spaceId, game, turnId);
      await done();
      return null;
    }
    if (reply.kind === "start") {
      await say(ctx, spaceId, await start(ctx, spaceId, space?.platform ?? "unknown", reply.code), turnId);
      await done();
      return null;
    }
    // Without a link the game has answered already.
    if (!chat) { await done(); return null; }
    chat = (await ctx.db.get(chat._id))!;
    const answer = await handle(ctx, chat, reply);
    if (answer === "ask") {
      // Only questions need a model, so only they leave the transaction.
      await photon.setSpaceTyping(ctx, { spaceId, turnId });
      await ctx.scheduler.runAfter(0, internal.chat.answer, { spaceId, turnId, incidentId: chat.currentIncidentId!, question: (reply as { text: string }).text });
      return null;
    }
    await say(ctx, spaceId, answer, turnId);
    await done();
    return null;
  },
});

async function start(ctx: MutationCtx, spaceId: string, platform: string, code?: string): Promise<string> {
  const chat = await ctx.db.query("chats").withIndex("by_space", (q) => q.eq("spaceId", spaceId)).unique();
  if (!code) return HELP;

  const upsert = async (who: { userId?: Doc<"chats">["userId"]; visitorId?: string }) => {
    // One chat has one owner. Linking again moves it.
    const row = { spaceId, platform, ...who, lastMessageAt: Date.now() };
    if (chat) await ctx.db.replace(chat._id, row);
    else await ctx.db.insert("chats", row);
  };

  const visitor = /^d-([a-z0-9]{8,40})$/.exec(code);
  if (visitor) {
    // A demo link must never detach someone's real account.
    if (chat?.userId) return "This chat is already linked to your account, so I'll leave the demo out of it.";
    await upsert({ visitorId: visitor[1]! });
    return "You're in. Go back to the page and press Break it. My apology will land here.";
  }

  const link = await ctx.db.query("linkCodes").withIndex("by_code", (q) => q.eq("code", code)).unique();
  if (!link || link.expiresAt < Date.now()) return `That code has expired or was already used. Get a new one at ${siteUrl()}.`;
  await ctx.db.delete(link._id);
  await upsert({ userId: link.userId });
  return `Linked. Next time your app crashes, I'll find the session where I wrote that code and apologise here.\n\nReply help to see what else I understand.`;
}

async function openIncidents(ctx: MutationCtx, chat: Doc<"chats">): Promise<Doc<"incidents">[]> {
  const rows = chat.userId
    ? await ctx.db.query("incidents").withIndex("by_owner", (q) => q.eq("ownerId", chat.userId!)).order("desc").take(60)
    : await ctx.db.query("incidents").withIndex("by_visitor", (q) => q.eq("visitorId", chat.visitorId!)).order("desc").take(20);
  // The demo's crashes belong to its visitors, not to the owner's list.
  return rows.filter((i) => i.status !== "forgiven" && (chat.visitorId ? true : !i.visitorId)).slice(0, 9);
}

const LABEL: Record<Doc<"incidents">["status"], string> = {
  investigating: "looking into it", apologized: "waiting for your answer", accepted: "waiting for a fix",
  in_review: "fix in review", probation: "on probation", awaiting: "asking to be forgiven", forgiven: "forgiven", muted: "muted",
};

/** Returns the answer, or "ask" when it takes a model. */
async function handle(ctx: MutationCtx, chat: Doc<"chats">, reply: Exclude<Reply, { kind: "start" }>): Promise<string> {
  if (reply.kind === "help") return HELP;
  if (reply.kind === "unlink") {
    await ctx.db.delete(chat._id);
    return "Unlinked. I won't text you again unless you connect this chat from the site.";
  }
  if (reply.kind === "list" || reply.kind === "pick") {
    const open = await openIncidents(ctx, chat);
    if (open.length === 0) return "Nothing open. I haven't broken anything, that I know of.";
    if (reply.kind === "pick") {
      const chosen = open[reply.index - 1];
      if (!chosen) return `There are only ${open.length}. Reply list to see them.`;
      await ctx.db.patch(chat._id, { currentIncidentId: chosen._id });
      return `Talking about ${where(chosen)} now: ${chosen.errorType}. It's ${LABEL[chosen.status]}.`;
    }
    return [`${open.length} open:`, ...open.map((i, n) => `${n + 1}. ${where(i)}, ${i.errorType}, ${LABEL[i.status]}${i._id === chat.currentIncidentId ? " (this one)" : ""}`), "Reply with a number to switch."].join("\n");
  }

  const incident = chat.currentIncidentId ? await ctx.db.get(chat.currentIncidentId) : null;
  const mine = incident && (chat.userId ? incident.ownerId === chat.userId : incident.visitorId === chat.visitorId);
  if (!incident || !mine) return "Nothing to talk about yet. When your app crashes, I'll write first.";

  const id = incident._id;
  const app = await ctx.db.get(incident.appId);
  const span = duration(app?.probationMinutes ?? 1440);
  const s = incident.status;
  if (s === "investigating" && ["accept", "forgive", "reject", "why", "question", "fixed"].includes(reply.kind)) {
    return "Give me a moment, I'm still reading my old session.";
  }

  switch (reply.kind) {
    case "accept":
    case "forgive": {
      // "ok" and "yes" both mean yes to whatever was asked last.
      if (s === "awaiting" || (s === "probation" && reply.kind === "forgive")) {
        await happen(ctx, id, "forgive");
        return `Thank you. I'll try to deserve it.\n\n${where(incident)} is closed. If it breaks again, you'll hear from me first.`;
      }
      if (incident.practice) return (await happen(ctx, id, "accepted")) ? "Thank you. That was the whole rehearsal. Next time you hear from me, something really broke." : "That rehearsal is over.";
      if (await happen(ctx, id, "accepted")) return "Thank you. It isn't over until it's fixed, so reply fixed when the patch is out, or fix 12 if it's change 12 on Entire.";
      if (s === "accepted") return "You already accepted, and I'm grateful. Reply fixed when the patch is out.";
      if (s === "probation") return `I'm on probation for ${span}. I'll ask you once it's over. Reply forgive if you'd rather not wait.`;
      if (s === "in_review") return `Your fix is still in review. I'll tell you when it merges.`;
      if (s === "muted") return "This one is muted. Reply unmute first.";
      return "This one is already forgiven. Thank you, again.";
    }
    case "reject": {
      const updated = await happen(ctx, id, "rejected", { ...(reply.complaint ? { complaint: reply.complaint, note: `Not good enough: ${reply.complaint}` } : {}) });
      if (!updated) return s === "forgiven" ? "You forgave this one already. If it crashed again, Sentry will tell me." : "Noted. I'll keep quiet until it's fixed.";
      return updated.status === "probation" ? `Fair. Another ${span} of probation, then I'll ask again.` : "Fair. Let me read that session again and do better.";
    }
    case "fixed": {
      if (incident.practice) return "Nothing to fix, this one is practice. Reply accept to finish it.";
      if (reply.change !== undefined) {
        if (!app?.entireSecret) return "I can only follow a change on Entire with a service account, and this app has none. Reply fixed once it's live.";
        if (!(await happen(ctx, id, "fix_linked", { fixNumber: reply.change, note: `Following change ${reply.change} on Entire` }))) return `I can't link a fix while this one is ${LABEL[s]}.`;
        return `Following change ${reply.change} on Entire. I'll tell you what its gates say, and probation starts when it merges.`;
      }
      if (await happen(ctx, id, "fixed")) return `Good. I'm on probation: ${span} with no sign of this crash in Sentry, then I'll ask you to forgive me.`;
      return s === "probation" ? `Already on probation for ${span}.` : `This one is ${LABEL[s]}.`;
    }
    case "why": {
      const apology = await latestApology(ctx, id);
      return apology ? whyText(apology) : "I haven't written that apology yet.";
    }
    case "show":
      return chat.userId ? `${siteUrl()}/incidents/${id}` : `${siteUrl()}/demo`;
    case "mute":
      return (await happen(ctx, id, "mute")) ? "Muted. I'll still count the crashes. Reply unmute if you change your mind." : "Already muted.";
    case "unmute": {
      if (s !== "muted") return "This one isn't muted.";
      const back = incident.statusBeforeMute ?? "apologized";
      // Timers stopped while it was muted, so probation starts over.
      await ctx.db.patch(id, { status: back === "probation" || back === "awaiting" || back === "in_review" ? "accepted" : back === "investigating" ? "apologized" : back, statusBeforeMute: undefined });
      return "Listening again.";
    }
    case "question": {
      if (!modelReady()) return "I can't answer questions right now. Reply why for the cause and the receipts.";
      if (!(await limits.limit(ctx, "question", { key: chat.spaceId })).ok) return "That's a lot of questions for one hour. Reply why for the full story.";
      return "ask";
    }
  }
}

export const answer = internalAction({
  args: { spaceId: v.string(), turnId: v.string(), incidentId: v.id("incidents"), question: v.string() },
  returns: v.null(),
  handler: async (ctx, { spaceId, turnId, incidentId, question }) => {
    const input = await ctx.runQuery(internal.chat.context, { incidentId });
    const result = input && (await answerQuestion({ question, ...input }));
    const text = !result
      ? "I can't tell from the session. Reply why for what I do know."
      : [result.text, result.receipt ? quoteLine(result.receipt, input.agent) : ""].filter(Boolean).join("\n\n");
    await say(ctx, spaceId, text, turnId);
    await photon.completeTurn(ctx, { spaceId, turnId });
    return null;
  },
});

export const context = internalQuery({
  args: { incidentId: v.id("incidents") },
  handler: async (ctx, { incidentId }) => {
    const crash = await ctx.db.get(incidentId);
    const apology = await ctx.db.query("apologies").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).order("desc").first();
    const evidence = await ctx.db.query("evidence").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).unique();
    if (!crash || !apology) return null;
    return { crash, apology: apology.body, evidence: evidence?.turns ?? [], agent: apology.session?.agent };
  },
});
