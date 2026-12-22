import { v } from "convex/values";
import { MISTAKES, byId, type Mistake } from "../shared/mistakes";
import { httpAction, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { siteUrl } from "./lib/words";
import { limits } from "./limits";
import { proven } from "./proof";

/** Forgive or not. No accounts: a visitor is a random id their browser made up. */

const VOTER = /^[a-z0-9]{16,40}$/;
export interface Tally { forgave: number; refused: number }
const tallyDoc = (ctx: QueryCtx, id: string) => ctx.db.query("tallies").withIndex("by_mistake", (q) => q.eq("mistakeId", id)).unique();
const verdictDoc = (ctx: QueryCtx, voterId: string, id: string) => ctx.db.query("verdicts").withIndex("by_voter", (q) => q.eq("voterId", voterId).eq("mistakeId", id)).unique();
export async function tallyOf(ctx: QueryCtx, id: string): Promise<Tally> {
  const t = await tallyDoc(ctx, id);
  return { forgave: t?.forgave ?? 0, refused: t?.refused ?? 0 };
}

/** The cards that may be shown now. News needs no proof from us: it links to its source. */
export async function deck(ctx: QueryCtx): Promise<Mistake[]> {
  const good = await proven(ctx);
  return MISTAKES.filter((m) => m.source.kind === "news" || good.has(m.id));
}

/** What a browser needs to start: which cards hold up, and what this person said before. */
export const state = query({
  args: { voterId: v.string() },
  handler: async (ctx, { voterId }) => {
    const proofs = [...(await proven(ctx)).values()].map((p) => ({ id: p.mistakeId, checkedAt: p.checkedAt, agent: p.agent, model: p.model, said: p.found.map((f) => f.at ?? null) }));
    const mine = VOTER.test(voterId) ? await ctx.db.query("verdicts").withIndex("by_voter", (q) => q.eq("voterId", voterId)).take(200) : [];
    return { proofs, mine: mine.map((m) => ({ id: m.mistakeId, forgive: m.forgive })), bot: process.env.TELEGRAM_BOT ?? null };
  },
});

/** Live, but only for people who have answered: nobody should be told what to think. */
export const tally = query({
  args: { voterId: v.string(), mistakeId: v.string() },
  handler: async (ctx, { voterId, mistakeId }): Promise<Tally | null> =>
    VOTER.test(voterId) && (await verdictDoc(ctx, voterId, mistakeId)) ? await tallyOf(ctx, mistakeId) : null,
});

/** The counts for everything this person has judged. */
export const tallies = query({
  args: { voterId: v.string() },
  handler: async (ctx, { voterId }): Promise<Record<string, Tally>> => {
    if (!VOTER.test(voterId)) return {};
    const mine = new Set((await ctx.db.query("verdicts").withIndex("by_voter", (q) => q.eq("voterId", voterId)).take(200)).map((m) => m.mistakeId));
    const rows = await ctx.db.query("tallies").take(200);
    return Object.fromEntries(rows.filter((t) => mine.has(t.mistakeId)).map((t) => [t.mistakeId, { forgave: t.forgave, refused: t.refused }]));
  },
});

/** One answer per person. Changing your mind moves it, it never counts twice. */
export async function giveVerdict(ctx: MutationCtx, voterId: string, mistakeId: string, forgive: boolean): Promise<Tally | null> {
  if (!byId.has(mistakeId)) return null;
  const mine = await verdictDoc(ctx, voterId, mistakeId);
  const old = await tallyDoc(ctx, mistakeId);
  const now: Tally = { forgave: old?.forgave ?? 0, refused: old?.refused ?? 0 };
  if (mine?.forgive === forgive) return now;
  if (mine) {
    await ctx.db.patch(mine._id, { forgive });
    if (mine.forgive) now.forgave--; else now.refused--;
  } else await ctx.db.insert("verdicts", { mistakeId, voterId, forgive });
  if (forgive) now.forgave++; else now.refused++;
  if (old) await ctx.db.patch(old._id, now);
  else await ctx.db.insert("tallies", { mistakeId, ...now });
  return now;
}

export const judge = mutation({
  args: { voterId: v.string(), mistakeId: v.string(), forgive: v.boolean() },
  returns: v.union(v.object({ ok: v.literal(true), forgave: v.number(), refused: v.number() }), v.object({ ok: v.literal(false), why: v.union(v.literal("slow"), v.literal("unknown")) })),
  handler: async (ctx, { voterId, mistakeId, forgive }) => {
    if (!VOTER.test(voterId) || !(await deck(ctx)).some((m) => m.id === mistakeId)) return { ok: false as const, why: "unknown" as const };
    if (!(await limits.limit(ctx, "judge", { key: voterId })).ok || !(await limits.limit(ctx, "judgeAll")).ok) return { ok: false as const, why: "slow" as const };
    const now = await giveVerdict(ctx, voterId, mistakeId, forgive);
    return now ? { ok: true as const, ...now } : { ok: false as const, why: "unknown" as const };
  },
});

/** Takes back everything one person said. The counts go down with it. */
export const forget = mutation({
  args: { voterId: v.string() },
  returns: v.number(),
  handler: async (ctx, { voterId }) => {
    if (!VOTER.test(voterId)) return 0;
    const mine = await ctx.db.query("verdicts").withIndex("by_voter", (q) => q.eq("voterId", voterId)).take(200);
    for (const m of mine) {
      const t = await tallyDoc(ctx, m.mistakeId);
      if (t) await ctx.db.patch(t._id, m.forgive ? { forgave: Math.max(0, t.forgave - 1) } : { refused: Math.max(0, t.refused - 1) });
      await ctx.db.delete(m._id);
    }
    return mine.length;
  },
});

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** GET /s/<id>: what a link preview sees. People are sent on to the card. */
export const share = httpAction(async (_ctx, req) => {
  const m = byId.get(new URL(req.url).pathname.split("/").at(-1) ?? "");
  if (!m) return Response.redirect(siteUrl() || "/", 302);
  const to = `${siteUrl()}/m/${m.id}`;
  const title = `${m.title}. Would you forgive it?`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="description" content="${esc(m.story)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(m.story)}">
<meta property="og:image" content="${siteUrl()}/cards/${m.id}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${esc(to)}"></head><body><a href="${esc(to)}">${esc(m.title)}</a></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300", "Content-Security-Policy": "default-src 'none'" } });
});
