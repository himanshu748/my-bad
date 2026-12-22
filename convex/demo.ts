import { ConvexError, type Infer, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { randomToken, seal } from "./lib/crypto";
import { parseSecret } from "./lib/entire";
import { siteUrl } from "./lib/words";
import { limits } from "./limits";
import { normalizeRepo } from "./apps";
import { answerKind, applyAnswer, askAbout, cleanQuestion, detail } from "./incidents";
import { receipt } from "./schema";

/**
 * The public demo is one real app with a real bug. A visitor's browser runs
 * the buggy code, Sentry catches it, and the rest is the same path every
 * other app takes.
 */

const visitor = v.string();
const okVisitor = (id: string) => /^[a-z0-9]{16,40}$/.test(id);
const demoApp = (ctx: QueryCtx) => ctx.db.query("apps").withIndex("by_demo", (q) => q.eq("isDemo", true)).first();

export const info = query({
  args: {},
  handler: async (ctx) => {
    const app = await demoApp(ctx);
    return { live: Boolean(app?.sentrySecret), bot: process.env.TELEGRAM_BOT ?? null, repo: app?.repo.replace(/^gh\//, "") ?? null };
  },
});

/** Asked before the browser crashes itself, so nobody can drain the quota. */
export const allow = mutation({
  args: { visitorId: visitor },
  returns: v.null(),
  handler: async (ctx, { visitorId }) => {
    if (!okVisitor(visitorId)) throw new ConvexError({ code: "BAD_INPUT", message: "Reload the page and try again." });
    if (!(await demoApp(ctx))?.sentrySecret) throw new ConvexError({ code: "NOT_LIVE", message: "The live demo isn't connected right now. The example on this page still shows how it goes." });
    const mine = await limits.limit(ctx, "demoBreak", { key: visitorId });
    if (!mine.ok) throw new ConvexError({ code: "RATE_LIMITED", message: `You've broken it enough for now. Try again in ${Math.ceil(mine.retryAfter / 60_000)} minutes.` });
    if (!(await limits.limit(ctx, "demoBreakAll")).ok) throw new ConvexError({ code: "RATE_LIMITED", message: "The demo has had enough for today. The example on this page still shows how it goes." });
    return null;
  },
});

const latest = (ctx: QueryCtx, visitorId: string) =>
  ctx.db.query("incidents").withIndex("by_visitor", (q) => q.eq("visitorId", visitorId)).order("desc").first();

export const watch = query({
  args: { visitorId: visitor },
  handler: async (ctx, { visitorId }) => {
    if (!okVisitor(visitorId)) return null;
    const incident = await latest(ctx, visitorId);
    const linked = (await ctx.db.query("chats").withIndex("by_visitor", (q) => q.eq("visitorId", visitorId)).first()) !== null;
    return { linked, ...(incident ? { crash: await detail(ctx, incident) } : {}) };
  },
});

/** The visitor's own crash, or nothing. */
export const mayAsk = internalMutation({
  args: { visitorId: visitor },
  returns: v.id("incidents"),
  handler: async (ctx, { visitorId }) => {
    const incident = okVisitor(visitorId) ? await latest(ctx, visitorId) : null;
    if (!incident) throw new ConvexError({ code: "NOT_FOUND", message: "Break it first." });
    if (!(await limits.limit(ctx, "question", { key: visitorId })).ok) throw new ConvexError({ code: "RATE_LIMITED", message: "That's a lot of questions for one hour. Try again in a few minutes." });
    return incident._id;
  },
});

export const ask = action({
  args: { visitorId: visitor, question: v.string() },
  returns: v.object({ text: v.string(), receipt: v.optional(receipt) }),
  handler: async (ctx, { visitorId, question }): Promise<{ text: string; receipt?: Infer<typeof receipt> }> => {
    const text = cleanQuestion(question);
    return await askAbout(ctx, await ctx.runMutation(internal.demo.mayAsk, { visitorId }), text);
  },
});

export const answer = mutation({
  args: { visitorId: visitor, answer: answerKind, complaint: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { visitorId, answer: a, complaint }) => {
    const incident = okVisitor(visitorId) ? await latest(ctx, visitorId) : null;
    if (!incident) throw new ConvexError({ code: "NOT_FOUND", message: "Break it first." });
    if (a === "reject" && !(await limits.limit(ctx, "question", { key: visitorId })).ok) throw new ConvexError({ code: "RATE_LIMITED", message: "That's as sorry as I can get in one hour." });
    const text = complaint?.trim().slice(0, 300);
    await applyAnswer(ctx, incident, a, text ? { complaint: text } : {});
    return null;
  },
});

/**
 * Run once by whoever deploys: `npx convex run demo:setup`.
 * Reads DEMO_* from the deployment's environment so no secret is typed.
 */
export const setup = internalMutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const { DEMO_REPO, DEMO_BRANCH, DEMO_SENTRY_CLIENT_SECRET, DEMO_ENTIRE_SECRET } = process.env;
    if (!DEMO_REPO || !DEMO_SENTRY_CLIENT_SECRET) throw new Error("Set DEMO_REPO and DEMO_SENTRY_CLIENT_SECRET first");
    const existing = await demoApp(ctx);
    const ownerId = existing?.ownerId ?? (await ctx.db.insert("users", {}));
    const parsed = DEMO_ENTIRE_SECRET ? parseSecret(DEMO_ENTIRE_SECRET) : null;
    if (DEMO_ENTIRE_SECRET && !parsed) throw new Error("DEMO_ENTIRE_SECRET isn't an Entire service account secret");
    const app = {
      ownerId, name: "Crumb & Co", repo: normalizeRepo(DEMO_REPO), branch: DEMO_BRANCH ?? "main", sourceRoot: "public",
      hookKey: existing?.hookKey ?? randomToken(28), isDemo: true, probationMinutes: 2,
      sentrySecret: await seal(DEMO_SENTRY_CLIENT_SECRET, ownerId),
      ...(DEMO_ENTIRE_SECRET && parsed ? { entireSecret: await seal(DEMO_ENTIRE_SECRET, ownerId), entireAccountId: parsed.accountId } : {}),
    };
    if (existing) await ctx.db.replace(existing._id, app);
    else await ctx.db.insert("apps", app);
    return `Point the Sentry integration at ${siteUrl()}/hooks/sentry/${app.hookKey}`;
  },
});
