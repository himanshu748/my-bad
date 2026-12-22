import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { httpAction, internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { siteUrl } from "./lib/words";
import { limits } from "./limits";
import { latestApology } from "./model";
import { gelFor } from "./incidents";

/** Published apologies. Only what this file picks out is ever public. */

async function bySlug(ctx: QueryCtx, slug: string): Promise<Doc<"incidents"> | null> {
  if (!/^[a-z0-9]{12}$/.test(slug)) return null;
  return await ctx.db.query("incidents").withIndex("by_slug", (q) => q.eq("slug", slug)).unique();
}

export const get = query({
  args: { slug: v.string(), voterId: v.optional(v.string()) },
  handler: async (ctx, { slug, voterId }) => {
    const incident = await bySlug(ctx, slug);
    const apology = incident && (await latestApology(ctx, incident._id));
    if (!incident || !apology) return null;
    const vote = voterId ? await ctx.db.query("votes").withIndex("by_incident_voter", (q) => q.eq("incidentId", incident._id).eq("voterId", voterId)).unique() : null;
    return {
      icing: apology.icing, body: apology.body, cause: apology.cause, receipts: apology.receipts, round: apology.round,
      agent: apology.session?.agent, model: apology.session?.model, at: apology._creationTime,
      where: incident.file ? `${incident.file.split("/").at(-1)}${incident.line ? `:${incident.line}` : ""}` : null,
      errorType: incident.errorType, crashes: incident.crashes, relapses: incident.relapses, status: incident.status, gel: gelFor(incident),
      seed: incident._id as string, probationStartedAt: incident.probationStartedAt, probationEndsAt: incident.probationEndsAt,
      votesYes: incident.votesYes, votesNo: incident.votesNo, myVote: vote ? vote.forgive : null,
    };
  },
});

export const vote = mutation({
  args: { slug: v.string(), voterId: v.string(), forgive: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { slug, voterId, forgive }) => {
    const incident = await bySlug(ctx, slug);
    if (!incident || !/^[a-z0-9]{16,40}$/.test(voterId)) return null;
    // Votes are for fun and need no account, so the page as a whole is capped.
    if (!(await limits.limit(ctx, "vote", { key: incident._id })).ok) return null;
    const mine = await ctx.db.query("votes").withIndex("by_incident_voter", (q) => q.eq("incidentId", incident._id).eq("voterId", voterId)).unique();
    if (mine?.forgive === forgive) return null;
    let { votesYes, votesNo } = incident;
    if (mine) {
      await ctx.db.patch(mine._id, { forgive });
      if (forgive) votesNo--; else votesYes--;
    } else await ctx.db.insert("votes", { incidentId: incident._id, voterId, forgive });
    if (forgive) votesYes++; else votesNo++;
    await ctx.db.patch(incident._id, { votesYes, votesNo });
    return null;
  },
});

export const preview = internalQuery({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const incident = await bySlug(ctx, slug);
    const apology = incident && (await latestApology(ctx, incident._id));
    return apology ? { icing: apology.icing, body: apology.body, cakeId: apology.cakeId } : null;
  },
});

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lastPart = (req: Request) => new URL(req.url).pathname.split("/").at(-1) ?? "";

/** GET /share/<slug>: link previews can't run the app, so they get plain tags. */
export const share = httpAction(async (ctx, req) => {
  const slug = lastPart(req);
  const p = await ctx.runQuery(internal.wall.preview, { slug });
  if (!p) return Response.redirect(siteUrl() || "/", 302);
  const to = `${siteUrl()}/a/${slug}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.icing)}</title>
<meta name="description" content="${esc(p.body)}"><meta property="og:title" content="${esc(p.icing)}"><meta property="og:description" content="${esc(p.body)}">
<meta property="og:image" content="${siteUrl()}/cake/${slug}"><meta property="og:image:width" content="1000"><meta property="og:image:height" content="750"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${esc(to)}"></head><body><a href="${esc(to)}">Read the apology</a></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300", "Content-Security-Policy": "default-src 'none'" } });
});

/** GET /cake/<slug>: the picture of a published apology. */
export const cake = httpAction(async (ctx, req) => {
  const p = await ctx.runQuery(internal.wall.preview, { slug: lastPart(req) });
  const blob = p?.cakeId ? await ctx.storage.get(p.cakeId) : null;
  if (!blob) return new Response("Not found", { status: 404 });
  return new Response(blob, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" } });
});
