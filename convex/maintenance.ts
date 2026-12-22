import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";

const DAY = 86_400_000;
const BATCH = 100;

/** Deletes an incident and everything hanging off it. */
export async function removeIncident(ctx: MutationCtx, incidentId: Id<"incidents">): Promise<void> {
  const incident = await ctx.db.get(incidentId);
  if (!incident) return;
  for (const a of await ctx.db.query("apologies").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).collect()) {
    if (a.cakeId) await ctx.storage.delete(a.cakeId);
    await ctx.db.delete(a._id);
  }
  for (const e of await ctx.db.query("evidence").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).collect()) await ctx.db.delete(e._id);
  for (const e of await ctx.db.query("events").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).collect()) await ctx.db.delete(e._id);
  for (const vote of await ctx.db.query("votes").withIndex("by_incident_voter", (q) => q.eq("incidentId", incidentId)).take(2000)) await ctx.db.delete(vote._id);
  if (incident.video?.storageId) await ctx.storage.delete(incident.video.storageId);
  await ctx.db.delete(incidentId);
}

/** Old delivery ids, used-up link codes and week-old demo crashes. */
export const sweep = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const deliveries = await ctx.db.query("deliveries").withIndex("by_creation_time", (q) => q.lt("_creationTime", now - 3 * DAY)).take(BATCH * 5);
    for (const d of deliveries) await ctx.db.delete(d._id);
    const codes = await ctx.db.query("linkCodes").withIndex("by_creation_time", (q) => q.lt("_creationTime", now - DAY)).take(BATCH);
    for (const c of codes) await ctx.db.delete(c._id);
    const demo = await ctx.db.query("apps").withIndex("by_demo", (q) => q.eq("isDemo", true)).first();
    const old = demo
      ? await ctx.db.query("incidents").withIndex("by_app", (q) => q.eq("appId", demo._id).lt("_creationTime", now - 7 * DAY)).take(25)
      : [];
    for (const i of old) await removeIncident(ctx, i._id);
    if (deliveries.length === BATCH * 5 || codes.length === BATCH || old.length === 25) await ctx.scheduler.runAfter(0, internal.maintenance.sweep, {});
    return null;
  },
});

/** Runs until an app's crashes are all gone. */
export const removeAppData = internalMutation({
  args: { appId: v.id("apps") },
  returns: v.null(),
  handler: async (ctx, { appId }) => {
    const some = await ctx.db.query("incidents").withIndex("by_app", (q) => q.eq("appId", appId)).take(20);
    for (const i of some) await removeIncident(ctx, i._id);
    const deliveries = await ctx.db.query("deliveries").withIndex("by_request", (q) => q.eq("appId", appId)).take(200);
    for (const d of deliveries) await ctx.db.delete(d._id);
    if (some.length > 0 || deliveries.length > 0) await ctx.scheduler.runAfter(0, internal.maintenance.removeAppData, { appId });
    return null;
  },
});
