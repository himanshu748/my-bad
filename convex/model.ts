import { vOnCompleteArgs, Workpool } from "@convex-dev/workpool";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { advance, GRACE_MS, type Happening } from "./lib/states";
import { duration, where } from "./lib/words";
import { say } from "./photon";

export const investigations = new Workpool(components.investigations, {
  maxParallelism: 5,
  retryActionsByDefault: true,
  // 5 s, 10 s, 20 s, 40 s: long enough to outlast a busy API.
  defaultRetryBehavior: { maxAttempts: 5, initialBackoffMs: 5_000, base: 2 },
});
export { vOnCompleteArgs };

export async function log(ctx: MutationCtx, incidentId: Id<"incidents">, kind: string, text: string) {
  await ctx.db.insert("events", { incidentId, kind, text: text.slice(0, 500) });
}

/** Chats that should hear about an incident. */
export async function listeners(ctx: QueryCtx | MutationCtx, incident: Doc<"incidents">): Promise<Doc<"chats">[]> {
  if (incident.visitorId) {
    const visitorId = incident.visitorId;
    return await ctx.db.query("chats").withIndex("by_visitor", (q) => q.eq("visitorId", visitorId)).take(5);
  }
  return await ctx.db.query("chats").withIndex("by_user", (q) => q.eq("userId", incident.ownerId)).take(10);
}

export async function tell(ctx: MutationCtx, incident: Doc<"incidents">, text: string) {
  for (const chat of await listeners(ctx, incident)) {
    await ctx.db.patch(chat._id, { currentIncidentId: incident._id });
    await say(ctx, chat.spaceId, text);
  }
}

const EVENT_TEXT: Record<Happening, string> = {
  apology_written: "Apology written",
  accepted: "Apology accepted",
  rejected: "Not good enough",
  fix_linked: "Fix linked",
  fix_merged: "Fix merged, probation started",
  fix_closed: "Fix closed without merging",
  fixed: "Marked fixed, probation started",
  quiet: "Probation passed with no crash",
  forgive: "Forgiven",
  crashed_again: "Crashed again after the fix",
  mute: "Muted",
};

/**
 * The only way an incident changes state. Returns the updated incident, or
 * null when the step makes no sense from where it is now.
 */
export async function happen(
  ctx: MutationCtx,
  incidentId: Id<"incidents">,
  what: Happening,
  extra: { note?: string; complaint?: string; fixNumber?: number } = {},
): Promise<Doc<"incidents"> | null> {
  const incident = await ctx.db.get(incidentId);
  if (!incident) return null;
  const now = Date.now();
  if (what === "crashed_again" && incident.status === "probation" && now < (incident.probationStartedAt ?? 0) + graceFor(await ctx.db.get(incident.appId))) {
    return null;
  }
  let step = advance(incident.status, what);
  if (!step) return null;
  if (incident.practice) {
    // There is no fix to wait for, so accepting a rehearsal ends it.
    if (["fixed", "fix_linked", "crashed_again"].includes(what)) return null;
    if (what === "accepted") step = { to: "forgiven", effects: [] };
  }

  const patch: Partial<Doc<"incidents">> = { status: step.to };
  if (what === "mute") patch.statusBeforeMute = incident.status;
  if (extra.fixNumber !== undefined) {
    patch.fixNumber = extra.fixNumber;
    patch.fixState = undefined;
  }
  if (step.to !== "in_review" && step.to !== "probation") patch.dueAt = undefined;
  if (step.to === "forgiven") patch.forgivenAt = now;

  let ask: string | undefined;
  for (const effect of step.effects) {
    switch (effect) {
      case "relapse":
        patch.relapses = incident.relapses + 1;
        patch.forgivenAt = undefined;
        break;
      case "investigate":
        patch.complaint = extra.complaint?.slice(0, 300);
        break;
      case "start_probation": {
        const app = await ctx.db.get(incident.appId);
        patch.probationStartedAt = now;
        patch.probationEndsAt = now + (app?.probationMinutes ?? 1440) * 60_000;
        patch.dueAt = patch.probationEndsAt;
        break;
      }
      case "poll_fix":
        patch.dueAt = now;
        break;
      case "ask_forgiveness": {
        const app = await ctx.db.get(incident.appId);
        ask = `${where(incident)} has been quiet for ${duration(app?.probationMinutes ?? 1440)}. Sentry hasn't seen it once.\n\nDo you forgive me? Yes, or not yet.`;
        break;
      }
    }
  }
  await ctx.db.patch(incidentId, patch);
  await log(ctx, incidentId, what, extra.note ?? EVENT_TEXT[what]);
  const updated = (await ctx.db.get(incidentId))!;
  if (step.effects.includes("investigate")) await investigate(ctx, updated);
  if (ask) await tell(ctx, updated, ask);
  return updated;
}

/** Old builds keep crashing for a bit after a deploy. The demo has no deploy. */
const graceFor = (app: Doc<"apps"> | null) => (app?.isDemo ? 0 : GRACE_MS);

export async function investigate(ctx: MutationCtx, incident: Doc<"incidents">) {
  await investigations.enqueueAction(
    ctx,
    internal.investigate.run,
    { incidentId: incident._id, round: incident.round + 1 },
    { onComplete: internal.investigate.finished, context: { incidentId: incident._id, round: incident.round + 1 } },
  );
}

export async function latestApology(ctx: QueryCtx | MutationCtx, incidentId: Id<"incidents">) {
  return await ctx.db.query("apologies").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).order("desc").first();
}
