import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { httpAction, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { hmacSha256Hex, open, safeEqual } from "./lib/crypto";
import { type Crash, readSentryHook } from "./lib/sentryPayload";
import { limits } from "./limits";
import { happen, investigate, log } from "./model";

/**
 * POST /hooks/sentry/<hookKey>
 *
 * Sentry gives a webhook one second, so this checks the signature, stores the
 * crash and answers. Everything slow is queued.
 */
export const receive = httpAction(async (ctx, req) => {
  const hookKey = new URL(req.url).pathname.split("/").at(-1) ?? "";
  const app = await ctx.runQuery(internal.sentry.appForHook, { hookKey });
  // The same answer for a wrong key and a missing secret gives nothing away.
  if (!app?.sentrySecret) return new Response("Unknown hook", { status: 404 });

  const raw = await req.text();
  if (raw.length > 1_000_000) return new Response("Too large", { status: 413 });
  const signature = req.headers.get("sentry-hook-signature") ?? "";
  const expected = await hmacSha256Hex(await open(app.sentrySecret, app.ownerId), raw);
  if (!safeEqual(signature, expected)) {
    await ctx.runMutation(internal.sentry.noteBadSignature, { appId: app._id });
    return new Response("Bad signature", { status: 401 });
  }

  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response("Not JSON", { status: 400 }); }
  const hook = readSentryHook(req.headers.get("sentry-hook-resource"), payload);
  // Retries carry the same Request-ID. Without one, the body stands in.
  const requestId = req.headers.get("request-id") ?? (await hmacSha256Hex("body", raw));

  const result = await ctx.runMutation(internal.sentry.record, { appId: app._id, requestId, hook });
  return result === "limited"
    ? new Response("Slow down", { status: 429, headers: { "Retry-After": "60" } })
    : new Response(result, { status: 200 });
});

export const appForHook = internalQuery({
  args: { hookKey: v.string() },
  handler: async (ctx, { hookKey }) =>
    hookKey.length < 16 ? null : await ctx.db.query("apps").withIndex("by_hookKey", (q) => q.eq("hookKey", hookKey)).unique(),
});

export const noteBadSignature = internalMutation({
  args: { appId: v.id("apps") },
  returns: v.null(),
  handler: async (ctx, { appId }) => {
    const app = await ctx.db.get(appId);
    const message = "A webhook arrived with a signature that doesn't match the client secret.";
    if (app && app.lastHookError !== message) await ctx.db.patch(appId, { lastHookError: message });
    return null;
  },
});

const crash = v.object({
  issueId: v.string(), issueUrl: v.optional(v.string()), title: v.string(),
  errorType: v.string(), errorValue: v.string(),
  file: v.optional(v.string()), line: v.optional(v.number()), fn: v.optional(v.string()), codeLine: v.optional(v.string()),
  release: v.optional(v.string()), environment: v.optional(v.string()), visitorId: v.optional(v.string()),
});

export const record = internalMutation({
  args: {
    appId: v.id("apps"),
    requestId: v.string(),
    hook: v.union(
      v.object({ kind: v.literal("crash"), crash }),
      v.object({ kind: v.literal("issue"), issueId: v.string(), action: v.union(v.literal("resolved"), v.literal("unresolved")) }),
      v.object({ kind: v.literal("ignored"), reason: v.string() }),
    ),
  },
  returns: v.string(),
  handler: async (ctx, { appId, requestId, hook }) => {
    const app = await ctx.db.get(appId);
    if (!app) return "gone";
    const seen = await ctx.db.query("deliveries").withIndex("by_request", (q) => q.eq("appId", appId).eq("requestId", requestId)).first();
    if (seen) return "duplicate";
    if (!(await limits.limit(ctx, "sentryHook", { key: appId })).ok) return "limited";
    const result = await handle(ctx, app, hook);
    // A delivery we turned away must be allowed to come back.
    if (result !== "limited") await ctx.db.insert("deliveries", { appId, requestId });
    await ctx.db.patch(appId, { lastHookAt: Date.now(), lastHookError: undefined });
    return result;
  },
});

type Hook = ReturnType<typeof readSentryHook>;
async function handle(ctx: MutationCtx, app: Doc<"apps">, hook: Hook): Promise<string> {
  if (hook.kind === "ignored") return "ignored";

  const issueId = hook.kind === "crash" ? hook.crash.issueId : hook.issueId;
  const known = await ctx.db.query("incidents").withIndex("by_app_issue", (q) => q.eq("appId", app._id).eq("sentryIssueId", issueId)).first();
  if (hook.kind === "crash") return known ? await crashedAgain(ctx, known, hook.crash) : await firstCrash(ctx, app, hook.crash);
  if (!known) return "ignored";
  if (hook.action === "resolved") await happen(ctx, known._id, "fixed", { note: "Resolved in Sentry, probation started" });
  else await happen(ctx, known._id, "crashed_again", { note: "Reopened in Sentry" });
  return "ok";
}


async function crashedAgain(ctx: MutationCtx, known: Doc<"incidents">, c: Crash): Promise<string> {
  const { visitorId: _visitor, issueId: _issue, ...facts } = c;
  await ctx.db.patch(known._id, { ...facts, crashes: known.crashes + 1, lastSeenAt: Date.now() });
  await happen(ctx, known._id, "crashed_again");
  return "ok";
}

async function firstCrash(ctx: MutationCtx, app: Doc<"apps">, c: Crash): Promise<string> {
  if (!(await limits.limit(ctx, "investigate", { key: app._id })).ok) return "limited";
  const { issueId, visitorId, ...facts } = c;
  const incidentId = await ctx.db.insert("incidents", {
    appId: app._id,
    ownerId: app.ownerId,
    sentryIssueId: issueId,
    ...facts,
    // Only the demo may hand a crash to a visitor.
    ...(app.isDemo && visitorId ? { visitorId } : {}),
    status: "investigating",
    crashes: 1,
    lastSeenAt: Date.now(),
    round: 0,
    relapses: 0,
    votesYes: 0,
    votesNo: 0,
  });
  await log(ctx, incidentId, "crashed", `${c.errorType}: ${c.errorValue}`);
  await investigate(ctx, (await ctx.db.get(incidentId))!);
  return "ok";
}
