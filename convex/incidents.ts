import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, type ActionCtx, internalMutation, internalQuery, mutation, type MutationCtx, query, type QueryCtx } from "./_generated/server";
import { answerQuestion } from "./lib/apology";
import { randomToken } from "./lib/crypto";
import { modelReady } from "./lib/gemini";
import { siteUrl } from "./lib/words";
import { removeIncident } from "./maintenance";
import { limits } from "./limits";
import { happen, latestApology, listeners } from "./model";
import { requireUser } from "./users";
import { receipt } from "./schema";
import type { Gel } from "../shared/cake/art";

export const gelFor = (i: Pick<Doc<"incidents">, "relapses">): Gel => (i.relapses > 0 ? "blue" : "red");

async function owned(ctx: QueryCtx | MutationCtx, incidentId: Id<"incidents">): Promise<Doc<"incidents">> {
  const userId = await requireUser(ctx);
  const incident = await ctx.db.get(incidentId);
  if (!incident || incident.ownerId !== userId) throw new ConvexError({ code: "NOT_FOUND", message: "That apology doesn't exist, or it isn't yours." });
  return incident;
}

function apologyView(a: Doc<"apologies">) {
  return {
    round: a.round, at: a._creationTime, basis: a.basis, writer: a.writer, icing: a.icing, body: a.body, cause: a.cause, plan: a.plan,
    receipts: a.receipts, droppedQuotes: a.droppedQuotes, session: a.session, commit: a.commit, note: a.note, delivered: a.deliveredAt !== undefined,
  };
}

function incidentView(i: Doc<"incidents">) {
  return {
    id: i._id, at: i._creationTime, practice: i.practice === true, title: i.title, errorType: i.errorType, errorValue: i.errorValue,
    file: i.file, line: i.line, fn: i.fn, codeLine: i.codeLine, environment: i.environment, issueUrl: i.issueUrl,
    status: i.status, crashes: i.crashes, lastSeenAt: i.lastSeenAt, relapses: i.relapses, gel: gelFor(i),
    probationStartedAt: i.probationStartedAt, probationEndsAt: i.probationEndsAt, forgivenAt: i.forgivenAt,
    fixNumber: i.fixNumber, fixState: i.fixState, slug: i.slug, votesYes: i.votesYes, votesNo: i.votesNo,
  };
}

export async function detail(ctx: QueryCtx, incident: Doc<"incidents">) {
  const apologies = await ctx.db.query("apologies").withIndex("by_incident", (q) => q.eq("incidentId", incident._id)).order("desc").take(10);
  const events = await ctx.db.query("events").withIndex("by_incident", (q) => q.eq("incidentId", incident._id)).order("desc").take(60);
  return {
    incident: incidentView(incident),
    apologies: apologies.map(apologyView),
    events: events.reverse().map((e) => ({ id: e._id, at: e._creationTime, kind: e.kind, text: e.text })),
  };
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    const rows = await ctx.db.query("incidents").withIndex("by_owner", (q) => q.eq("ownerId", userId)).order("desc").take(100);
    const mine = rows.filter((i) => !i.visitorId);
    const names = new Map<Id<"apps">, string>();
    return await Promise.all(mine.map(async (i) => {
      if (!names.has(i.appId)) names.set(i.appId, (await ctx.db.get(i.appId))?.name ?? "Deleted app");
      return { ...incidentView(i), appName: names.get(i.appId)!, icing: (await latestApology(ctx, i._id))?.icing };
    }));
  },
});

export const get = query({
  args: { incidentId: v.string() },
  handler: async (ctx, { incidentId }) => {
    const userId = await requireUser(ctx);
    const id = ctx.db.normalizeId("incidents", incidentId);
    const incident = id && (await ctx.db.get(id));
    if (!incident || incident.ownerId !== userId) return null;
    const app = await ctx.db.get(incident.appId);
    const video = incident.video;
    return {
      ...(await detail(ctx, incident)),
      appName: app?.name ?? "Deleted app",
      probationMinutes: app?.probationMinutes ?? 1440,
      canFollowFix: Boolean(app?.entireSecret),
      chats: (await listeners(ctx, incident)).length,
      video: video ? { status: video.status, error: video.error, costCents: video.costCents, url: video.storageId ? await ctx.storage.getUrl(video.storageId) : null } : null,
      videoReady: Boolean(process.env.HEDRA_API_KEY),
    };
  },
});

export const answerKind = v.union(v.literal("accept"), v.literal("reject"), v.literal("fixed"), v.literal("forgive"), v.literal("mute"), v.literal("unmute"));

/** The same answers as in the chat, for people who'd rather click. */
export async function applyAnswer(ctx: MutationCtx, incident: Doc<"incidents">, answer: (typeof answerKind)["type"], extra: { complaint?: string; fixNumber?: number }): Promise<void> {
  const nope = () => { throw new ConvexError({ code: "WRONG_STATE", message: "That isn't possible from where this one stands. Refresh and try again." }); };
  if (answer === "unmute") {
    if (incident.status !== "muted") nope();
    const back = incident.statusBeforeMute;
    await ctx.db.patch(incident._id, { status: back === "apologized" || back === "forgiven" ? back : back === "investigating" ? "apologized" : "accepted", statusBeforeMute: undefined });
    return;
  }
  const done = answer === "accept" ? await happen(ctx, incident._id, "accepted")
    : answer === "reject" ? await happen(ctx, incident._id, "rejected", { ...(extra.complaint ? { complaint: extra.complaint, note: `Not good enough: ${extra.complaint}` } : {}) })
    : answer === "forgive" ? await happen(ctx, incident._id, "forgive")
    : answer === "mute" ? await happen(ctx, incident._id, "mute")
    : extra.fixNumber !== undefined ? await happen(ctx, incident._id, "fix_linked", { fixNumber: extra.fixNumber, note: `Following change ${extra.fixNumber} on Entire` })
    : await happen(ctx, incident._id, "fixed");
  if (!done) nope();
}

export const answer = mutation({
  args: { incidentId: v.id("incidents"), answer: answerKind, complaint: v.optional(v.string()), fixNumber: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const incident = await owned(ctx, args.incidentId);
    if (args.fixNumber !== undefined) {
      if (!Number.isInteger(args.fixNumber) || args.fixNumber < 1) throw new ConvexError({ code: "BAD_INPUT", message: "A change number is a whole number, like 12." });
      if (!(await ctx.db.get(incident.appId))?.entireSecret) throw new ConvexError({ code: "NO_ENTIRE", message: "Following a change needs an Entire service account on this app." });
    }
    const complaint = args.complaint?.trim().slice(0, 300);
    await applyAnswer(ctx, incident, args.answer, { ...(complaint ? { complaint } : {}), ...(args.fixNumber !== undefined ? { fixNumber: args.fixNumber } : {}) });
    return null;
  },
});

const answered = v.object({ text: v.string(), receipt: v.optional(receipt) });
type Answered = (typeof answered)["type"];

/** The chat's questions, for people who are reading on the site. */
export async function askAbout(ctx: ActionCtx, incidentId: Id<"incidents">, question: string): Promise<Answered> {
  const input = await ctx.runQuery(internal.chat.context, { incidentId });
  const result = input && (await answerQuestion({ question, ...input }));
  return result ?? { text: "I can't tell from the session. The cause and the commit above are all I know." };
}

export const ask = action({
  args: { incidentId: v.id("incidents"), question: v.string() },
  returns: answered,
  handler: async (ctx, { incidentId, question }): Promise<Answered> => {
    const text = cleanQuestion(question);
    await ctx.runMutation(internal.incidents.mayAsk, { incidentId });
    return await askAbout(ctx, incidentId, text);
  },
});

export function cleanQuestion(q: string): string {
  const text = q.trim().slice(0, 500);
  if (!text) throw new ConvexError({ code: "BAD_INPUT", message: "Type a question first." });
  if (!modelReady()) throw new ConvexError({ code: "NOT_LIVE", message: "I can't answer questions right now. The cause and the commit are above." });
  return text;
}

export const mayAsk = internalMutation({
  args: { incidentId: v.id("incidents") },
  returns: v.null(),
  handler: async (ctx, { incidentId }) => {
    const incident = await owned(ctx, incidentId);
    if (!(await limits.limit(ctx, "question", { key: incident.ownerId })).ok) throw new ConvexError({ code: "RATE_LIMITED", message: "That's a lot of questions for one hour. Try again in a few minutes." });
    return null;
  },
});

export const publish = mutation({
  args: { incidentId: v.id("incidents"), on: v.boolean() },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { incidentId, on }) => {
    const incident = await owned(ctx, incidentId);
    if (on && incident.practice) throw new ConvexError({ code: "WRONG_STATE", message: "A practice run can't be published. Nothing really broke." });
    if (!on) {
      await ctx.db.patch(incidentId, { slug: undefined });
      return null;
    }
    const apology = await latestApology(ctx, incidentId);
    if (!apology) throw new ConvexError({ code: "NOT_READY", message: "There's no apology to publish yet." });
    // A new address each time, so an old link stays dead after unpublishing.
    const slug = incident.slug ?? randomToken(12);
    await ctx.db.patch(incidentId, { slug });
    if (!apology.cakeId) await ctx.scheduler.runAfter(0, internal.cake.bakeOnly, { apologyId: apology._id });
    return `${siteUrl()}/share/${slug}`;
  },
});

export const remove = mutation({
  args: { incidentId: v.id("incidents") },
  returns: v.null(),
  handler: async (ctx, { incidentId }) => {
    await owned(ctx, incidentId);
    await removeIncident(ctx, incidentId);
    return null;
  },
});

export const cakeOrder = internalQuery({
  args: { apologyId: v.id("apologies") },
  handler: async (ctx, { apologyId }) => {
    const apology = await ctx.db.get(apologyId);
    const incident = apology && (await ctx.db.get(apology.incidentId));
    if (!apology || !incident) return null;
    return {
      icing: apology.icing, gel: gelFor(incident), seed: incident._id as string, cakeId: apology.cakeId,
      spaceIds: incident.status === "muted" ? [] : (await listeners(ctx, incident)).map((c) => c.spaceId),
    };
  },
});

export const setCake = internalMutation({
  args: { apologyId: v.id("apologies"), cakeId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { apologyId, cakeId }) => {
    const apology = await ctx.db.get(apologyId);
    if (!apology || apology.cakeId) await ctx.storage.delete(cakeId);
    else await ctx.db.patch(apologyId, { cakeId });
    return null;
  },
});
