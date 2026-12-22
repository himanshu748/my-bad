import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import { randomToken } from "./lib/crypto";
import { investigate, latestApology } from "./model";
import { removeIncident } from "./maintenance";

/**
 * Proves a deployment can write an apology, without anyone's account. The
 * commit, the line and the AI session are real and public, from Entire's own
 * CLI. The crash is a rehearsal, no chat hears about it and `finish` removes
 * every trace. Only the deploy key can call these. See scripts/livecheck.mjs.
 */
const REPO = "gh/entireio/cli";
export const LINE = {
  file: "cmd/entire/cli/remote_topology.go", line: 142, fn: "ambiguous",
  codeLine: "\treturn !t.explicitlySelected && unpinned > 1",
  release: "7a15f32532e0ec32661fdcf0650c1cc40dec8c20",
};

export const start = internalMutation({
  args: {},
  returns: v.id("incidents"),
  handler: async (ctx) => {
    const ownerId = await ctx.db.insert("users", {});
    const appId = await ctx.db.insert("apps", { ownerId, name: "Live check", hookKey: randomToken(28), repo: REPO, branch: "main", isDemo: false, probationMinutes: 5 });
    const incidentId = await ctx.db.insert("incidents", {
      appId, ownerId, practice: true, sentryIssueId: `practice-${randomToken(12)}`,
      title: "Live check", errorType: "LiveCheck", errorValue: "Nothing crashed. This is a check after a deploy.", ...LINE,
      status: "investigating", crashes: 1, lastSeenAt: Date.now(), round: 0, relapses: 0, votesYes: 0, votesNo: 0,
    });
    // Tidies up even if whoever started this never comes back.
    await ctx.scheduler.runAfter(15 * 60_000, internal.livecheck.finish, { incidentId });
    await investigate(ctx, (await ctx.db.get(incidentId))!);
    return incidentId;
  },
});

export const result = internalQuery({
  args: { incidentId: v.id("incidents") },
  handler: async (ctx, { incidentId }) => {
    const a = await latestApology(ctx, incidentId);
    return a && {
      writer: a.writer, basis: a.basis, body: a.body, icing: a.icing, quotes: a.receipts.length, dropped: a.droppedQuotes,
      agent: a.session?.agent ?? null, commit: a.commit?.sha ?? null, addedTheLine: a.commit?.addedTheLine ?? false, note: a.note ?? null,
    };
  },
});

/** Says whether it removed the check's own record. */
export const finish = internalMutation({
  args: { incidentId: v.id("incidents") },
  returns: v.boolean(),
  handler: async (ctx, { incidentId }) => {
    const incident = await ctx.db.get(incidentId);
    const app = incident && (await ctx.db.get(incident.appId));
    // Never touches an app a person made.
    if (!incident || !app || app.repo !== REPO || incident.errorType !== "LiveCheck") return false;
    await removeIncident(ctx, incidentId);
    await ctx.db.delete(app._id);
    await ctx.db.delete(app.ownerId);
    return true;
  },
});

/** Counts what a check left behind. Zero means every trace is gone. */
export const leftovers = internalQuery({
  args: { incidentId: v.id("incidents") },
  returns: v.number(),
  handler: async (ctx, { incidentId }) => {
    const rows = await Promise.all([
      ctx.db.query("apologies").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).collect(),
      ctx.db.query("evidence").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).collect(),
      ctx.db.query("events").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).collect(),
    ]);
    return rows.flat().length + ((await ctx.db.get(incidentId)) ? 1 : 0);
  },
});
