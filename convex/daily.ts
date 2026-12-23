import { v } from "convex/values";
import { byId, type Mistake } from "../shared/mistakes";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { deck, giveVerdict, tallyOf, type Tally } from "./game";
import { randomToken } from "./lib/crypto";
import type { Reply } from "./lib/replies";
import { siteUrl } from "./lib/words";
import { photonReady, say } from "./photon";

/** The same game by text: one mistake a day, answered with yes or no. */

const DAY = 86_400_000;
/** After this many days without an answer it stops by itself. */
const PATIENCE = 3;

export const cardText = (m: Mistake) => {
  const quote = m.said.at(-1);
  return [`${m.title}.`, m.story, quote ? `${m.who} said:\n“${quote}”` : `It was ${m.who}.`, "Do you forgive it? Reply yes or no."].join("\n\n");
};

export function resultText(m: Mistake, forgive: boolean, t: Tally): string {
  const all = t.forgave + t.refused;
  const same = forgive ? t.forgave : t.refused;
  const crowd = all <= 1 ? "You're the first to judge this one." : `${Math.round((same / all) * 100)}% of ${all} people agree with you.`;
  return [`${forgive ? "Forgiven." : "Not forgiven."} ${crowd}`, m.after, "Reply next for another one."].join("\n\n");
}

const playerOf = (ctx: MutationCtx, spaceId: string) => ctx.db.query("players").withIndex("by_space", (q) => q.eq("spaceId", spaceId)).unique();

/** Picks one this person hasn't judged, and remembers that it was asked. */
async function ask(ctx: MutationCtx, p: Doc<"players">): Promise<string | null> {
  const done = new Set((await ctx.db.query("verdicts").withIndex("by_voter", (q) => q.eq("voterId", p.voterId)).take(200)).map((d) => d.mistakeId));
  const cards = (await deck(ctx)).filter((m) => !done.has(m.id));
  // "next" without an answer moves on instead of asking the same thing again.
  const at = cards.findIndex((m) => m.id === p.asking);
  const card = cards[at + 1] ?? cards[0];
  if (!card) return null;
  await ctx.db.patch(p._id, { asking: card.id, askedAt: Date.now() });
  return cardText(card);
}

const ALL_DONE = () => `You've judged every mistake I have. See how you compare: ${siteUrl()}/all`;

/**
 * Answers a text if it belongs to the game, or returns null if it doesn't.
 * `busySince` is when an apology of this person's own app was last sent here:
 * the question asked last is the one a bare "yes" answers.
 */
export async function play(ctx: MutationCtx, spaceId: string, text: string, reply: Reply, linked: boolean, busySince: number): Promise<string | null> {
  let p = await playerOf(ctx, spaceId);
  const word = text.toLowerCase().replace(/^\//, "").replace(/[.!?]+$/, "").trim();
  const join = async (voterId: string) => (await ctx.db.get(await ctx.db.insert("players", { spaceId, voterId, askedAt: 0 })))!;

  if (reply.kind === "start" && reply.code?.startsWith("play-")) {
    const voterId = reply.code.slice(5);
    if (!/^[a-z0-9]{16,40}$/.test(voterId)) return `That link is broken. Open ${siteUrl()} and try again.`;
    // The same person as in the browser, so nothing is asked twice.
    if (p) await ctx.db.patch(p._id, { voterId, nextAt: Date.now() + DAY, missed: 0 });
    else p = await join(voterId);
    await ctx.db.patch(p._id, { nextAt: Date.now() + DAY });
    p = (await ctx.db.get(p._id))!;
    return `You'll get one real AI mistake a day. Reply stop to end it. Here's the first.\n\n${(await ask(ctx, p)) ?? ALL_DONE()}`;
  }

  if (p?.asking && p.askedAt >= busySince) {
    const forgive = reply.kind === "accept" || reply.kind === "forgive" ? true : reply.kind === "reject" ? false : null;
    const card = byId.get(p.asking);
    if (forgive !== null && card) {
      const t = (await giveVerdict(ctx, p.voterId, card.id, forgive)) ?? (await tallyOf(ctx, card.id));
      await ctx.db.patch(p._id, { asking: undefined, missed: 0 });
      return resultText(card, forgive, t);
    }
  }

  if (/^(next|another|another one|more|play|again|go|skip)$/.test(word) || (!linked && !p)) {
    // Someone who just says hello gets a mistake, not a manual.
    p ??= await join(randomToken(24));
    return (await ask(ctx, p)) ?? ALL_DONE();
  }
  if (word === "daily") {
    p ??= await join(randomToken(24));
    await ctx.db.patch(p._id, { nextAt: Date.now() + DAY, missed: 0 });
    return "Done. One real AI mistake a day, at about this time. Reply stop to end it.";
  }
  if (reply.kind === "unlink" && p) await ctx.db.patch(p._id, { nextAt: undefined, asking: undefined });
  if (linked) return null;
  if (reply.kind === "unlink") {
    return "Stopped. I won't write again unless you do.";
  }
  // A hello while a question is open gets the question again: it may never have arrived.
  const open = p?.asking && (reply.kind === "help" || reply.kind === "start") ? byId.get(p.asking) : undefined;
  if (open) return cardText(open);
  return p?.asking ? "Reply yes if you forgive it or no if you don't. Reply next to skip it." : "Reply next for a real AI mistake, daily to get one a day, or stop to end it.";
}

/** Sends today's to whoever is due. */
export const send = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!photonReady()) return null;
    const now = Date.now();
    const due = await ctx.db.query("players").withIndex("by_next", (q) => q.gt("nextAt", 0).lte("nextAt", now)).take(40);
    for (const p of due) {
      const missed = p.asking ? (p.missed ?? 0) + 1 : 0;
      if (missed >= PATIENCE) {
        await ctx.db.patch(p._id, { nextAt: undefined, asking: undefined, missed: 0 });
        await say(ctx, p.spaceId, "I'll leave you in peace. Reply daily if you want these again.");
        continue;
      }
      const text = await ask(ctx, p);
      await ctx.db.patch(p._id, { nextAt: text ? now + DAY : undefined, missed });
      await say(ctx, p.spaceId, text ?? ALL_DONE());
    }
    if (due.length === 40) await ctx.scheduler.runAfter(0, internal.daily.send, {});
    return null;
  },
});
