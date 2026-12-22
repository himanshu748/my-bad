import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { open } from "./lib/crypto";
import { EntireClient } from "./lib/entire";
import { SetupProblem } from "./lib/provenance";
import { duration, where } from "./lib/words";
import { happen, log, tell } from "./model";
import schema from "./schema";

const POLL_MS = 60_000;

/** Every minute: end probations that stayed quiet, and look at open fixes. */
export const tick = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const now = Date.now();
    const due = await ctx.db.query("incidents").withIndex("by_due", (q) => q.gt("dueAt", 0).lte("dueAt", now)).take(50);
    for (const incident of due) {
      if (incident.status === "probation") await happen(ctx, incident._id, "quiet");
      else if (incident.status === "in_review") {
        await ctx.db.patch(incident._id, { dueAt: now + POLL_MS });
        await ctx.scheduler.runAfter(0, internal.followup.checkFix, { incidentId: incident._id });
      } else await ctx.db.patch(incident._id, { dueAt: undefined });
    }
    return due.length;
  },
});

export const checkFix = internalAction({
  args: { incidentId: v.id("incidents") },
  returns: v.null(),
  handler: async (ctx, { incidentId }) => {
    const input = await ctx.runQuery(internal.followup.fixToCheck, { incidentId });
    if (!input) return null;
    const { app, number } = input;
    try {
      const entire = await EntireClient.connect({ secret: await open(app.entireSecret!, app.ownerId), accountId: app.entireAccountId! }, app.repo);
      const change = await entire.change(number);
      await ctx.runMutation(internal.followup.recordFix, { incidentId, number, ...(change ? { change } : {}) });
    } catch (e) {
      // A busy API is simply asked again next minute.
      if (e instanceof SetupProblem) await ctx.runMutation(internal.followup.recordFix, { incidentId, number, error: e.message });
      else console.warn(`fix check: ${e instanceof Error ? e.message : "unknown"}`);
    }
    return null;
  },
});

export const fixToCheck = internalQuery({
  args: { incidentId: v.id("incidents") },
  handler: async (ctx, { incidentId }) => {
    const incident = await ctx.db.get(incidentId);
    const app = incident && (await ctx.db.get(incident.appId));
    if (!incident || !app?.entireSecret || !app.entireAccountId || incident.status !== "in_review" || incident.fixNumber === undefined) return null;
    return { app, number: incident.fixNumber };
  },
});

const fixState = schema.tables.incidents.validator.fields.fixState;
const gates = fixState.fields.gates;
const passed = (outcome: string) => /^(pass(ed)?|success|satisfied|approved|ok|not_applicable)$/i.test(outcome);

export const recordFix = internalMutation({
  args: {
    incidentId: v.id("incidents"),
    number: v.number(),
    change: v.optional(v.object({ title: v.string(), status: v.string(), mergeable: v.optional(v.boolean()), gates })),
    error: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { incidentId, number, change, error }) => {
    const incident = await ctx.db.get(incidentId);
    if (!incident || incident.status !== "in_review" || incident.fixNumber !== number) return null;
    const before = incident.fixState;
    const now = Date.now();

    if (!change) {
      const message = error ?? `There's no change ${number} in this repository on Entire.`;
      await ctx.db.patch(incidentId, { dueAt: undefined, fixState: { status: "unknown", gates: [], checkedAt: now, error: message } });
      const back = await happen(ctx, incidentId, "fix_closed", { note: message });
      if (back) await tell(ctx, back, `${message} Check the number and reply fix again.`);
      return null;
    }

    await ctx.db.patch(incidentId, { fixState: { ...change, checkedAt: now } });
    if (change.status === "merged") {
      const updated = await happen(ctx, incidentId, "fix_merged", { note: `Change ${number} merged, probation started` });
      const app = await ctx.db.get(incident.appId);
      if (updated) await tell(ctx, updated, `Change ${number} merged. ${where(incident)} is on probation for ${duration(app?.probationMinutes ?? 1440)}. If Sentry stays quiet, I'll ask you to forgive me.`);
      return null;
    }
    if (change.status === "closed") {
      const updated = await happen(ctx, incidentId, "fix_closed");
      if (updated) await tell(ctx, updated, `Change ${number} was closed without merging, so I'm still waiting for a fix.`);
      return null;
    }
    // Only speak when a blocking gate changed its mind.
    const failing = change.gates.filter((g) => g.blocking && /fail|block|reject|changes_requested/i.test(g.outcome));
    const failingBefore = (before?.gates ?? []).filter((g) => g.blocking && /fail|block|reject|changes_requested/i.test(g.outcome)).length;
    const ready = change.gates.length > 0 && change.gates.filter((g) => g.blocking).every((g) => passed(g.outcome));
    const readyBefore = (before?.gates.length ?? 0) > 0 && before!.gates.filter((g) => g.blocking).every((g) => passed(g.outcome));
    if (failing.length > 0 && failing.length !== failingBefore) {
      const names = failing.map((g) => `${g.key.replace(/_/g, " ")}${g.findings ? ` (${g.findings} findings)` : ""}`).join(", ");
      await log(ctx, incidentId, "gates", `Entire is holding change ${number}: ${names}`);
      await tell(ctx, incident, `Entire is holding change ${number}: ${names}. My fix isn't good enough yet either.`);
    } else if (ready && !readyBefore) {
      await log(ctx, incidentId, "gates", `Every blocking gate on change ${number} passed`);
      await tell(ctx, incident, `Change ${number} passed every gate on Entire. It's yours to merge.`);
    }
    return null;
  },
});
