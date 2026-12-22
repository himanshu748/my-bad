import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalMutation, internalQuery, mutation, type MutationCtx, query, type QueryCtx } from "./_generated/server";
import { randomToken, seal } from "./lib/crypto";
import { parseSecret } from "./lib/entire";
import { SetupProblem } from "./lib/provenance";
import { siteUrl } from "./lib/words";
import { historyOf } from "./investigate";
import { limits } from "./limits";
import { requireUser } from "./users";

const bad = (message: string) => new ConvexError({ code: "BAD_INPUT", message });

/** Accepts a pasted address or a short name; stores `gh/owner/repo` or `et/project/repo`. */
export function normalizeRepo(input: string): string {
  const t = input.trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)/i.exec(t)
    ?? /^gh\/([\w.-]+)\/([\w.-]+)$/i.exec(t)
    ?? /^([\w.-]+)\/([\w.-]+)$/.exec(t);
  const e = /^(?:https?:\/\/(?:[\w-]+\.)*entire\.(?:com|io)\/)?et\/([\w.-]+)\/([\w.-]+)/i.exec(t);
  if (e) return `et/${e[1]}/${e[2]}`;
  if (m) return `gh/${m[1]}/${m[2]}`;
  throw bad("Use owner/repo, a github.com address, or et/project/repo for a repository on Entire.");
}

const fields = {
  name: v.string(),
  repo: v.string(),
  branch: v.optional(v.string()),
  sourceRoot: v.optional(v.string()),
  probationMinutes: v.optional(v.number()),
  /** Omitted means unchanged. An empty string removes the stored secret. */
  sentrySecret: v.optional(v.string()),
  entireSecret: v.optional(v.string()),
};

type Input = { name: string; repo: string; branch?: string; sourceRoot?: string; probationMinutes?: number; sentrySecret?: string; entireSecret?: string };

async function clean(input: Input, ownerId: Id<"users">) {
  const name = input.name.trim();
  if (name.length < 1 || name.length > 60) throw bad("Give the app a name of up to 60 characters.");
  const branch = input.branch?.trim() || "main";
  if (!/^[\w./-]{1,120}$/.test(branch)) throw bad("That doesn't look like a branch name.");
  const sourceRoot = input.sourceRoot?.trim().replace(/^\/+|\/+$/g, "") || undefined;
  if (sourceRoot && !/^[\w./@-]{1,200}$/.test(sourceRoot)) throw bad("The source folder should look like apps/web.");
  const probationMinutes = input.probationMinutes ?? 1440;
  if (!Number.isInteger(probationMinutes) || probationMinutes < 5 || probationMinutes > 43_200) throw bad("Probation can last from 5 minutes to 30 days.");

  const secrets: Partial<Doc<"apps">> = {};
  if (input.sentrySecret !== undefined) {
    const s = input.sentrySecret.trim();
    if (s && s.length < 16) throw bad("That's too short to be a Sentry client secret.");
    secrets.sentrySecret = s ? await seal(s, ownerId) : undefined;
  }
  if (input.entireSecret !== undefined) {
    const s = input.entireSecret.trim();
    const parsed = s ? parseSecret(s) : null;
    if (s && !parsed) throw bad("An Entire service account secret starts with ent_svc_.");
    secrets.entireSecret = s ? await seal(s, ownerId) : undefined;
    secrets.entireAccountId = parsed?.accountId;
  }
  return { name, repo: normalizeRepo(input.repo), branch, sourceRoot, probationMinutes, ...secrets };
}

export async function ownedApp(ctx: QueryCtx | MutationCtx, appId: Id<"apps">): Promise<Doc<"apps">> {
  const userId = await requireUser(ctx);
  const app = await ctx.db.get(appId);
  if (!app || app.ownerId !== userId) throw new ConvexError({ code: "NOT_FOUND", message: "That app doesn't exist, or it isn't yours." });
  return app;
}

/** Secrets never leave the server; the page only learns whether one is set. */
const view = (a: Doc<"apps">) => ({
  id: a._id, name: a.name, repo: a.repo, branch: a.branch, sourceRoot: a.sourceRoot ?? "", probationMinutes: a.probationMinutes,
  webhookUrl: `${siteUrl()}/hooks/sentry/${a.hookKey}`,
  hasSentrySecret: Boolean(a.sentrySecret), hasEntireSecret: Boolean(a.entireSecret),
  lastHookAt: a.lastHookAt, lastHookError: a.lastHookError,
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    return (await ctx.db.query("apps").withIndex("by_owner", (q) => q.eq("ownerId", userId)).order("desc").take(50)).map(view);
  },
});

export const create = mutation({
  args: fields,
  returns: v.id("apps"),
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    if (!(await limits.limit(ctx, "createApp", { key: userId })).ok) throw new ConvexError({ code: "RATE_LIMITED", message: "That's a lot of apps for one day. Try again tomorrow." });
    return await ctx.db.insert("apps", { ownerId: userId, hookKey: randomToken(28), isDemo: false, ...(await clean(args, userId)) });
  },
});

export const update = mutation({
  args: { appId: v.id("apps"), ...fields },
  returns: v.null(),
  handler: async (ctx, { appId, ...args }) => {
    const app = await ownedApp(ctx, appId);
    const next = await clean(args, app.ownerId);
    await ctx.db.patch(appId, { ...next, ...(args.sentrySecret !== undefined ? { lastHookError: undefined } : {}) });
    return null;
  },
});

export const remove = mutation({
  args: { appId: v.id("apps") },
  returns: v.null(),
  handler: async (ctx, { appId }) => {
    await ownedApp(ctx, appId);
    await ctx.db.delete(appId);
    await ctx.scheduler.runAfter(0, internal.maintenance.removeAppData, { appId });
    return null;
  },
});

export const forTest = internalQuery({
  args: { appId: v.id("apps") },
  handler: async (ctx, { appId }) => await ownedApp(ctx, appId),
});

export const countTest = internalMutation({
  args: { key: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { key }) => (await limits.limit(ctx, "testSetup", { key })).ok,
});

/** Reads the repository for real, so a wrong setting shows before a crash does. */
export const testHistory = action({
  args: { appId: v.id("apps"), path: v.string() },
  returns: v.object({ ok: v.boolean(), message: v.string() }),
  handler: async (ctx, { appId, path }): Promise<{ ok: boolean; message: string }> => {
    const app = await ctx.runQuery(internal.apps.forTest, { appId });
    if (!(await ctx.runMutation(internal.apps.countTest, { key: app.ownerId }))) return { ok: false, message: "Too many checks in a row. Wait a minute." };
    const file = path.trim().replace(/^\/+/, "").slice(0, 300);
    if (!file) return { ok: false, message: "Type the path of a file your AI wrote, like src/checkout.ts." };
    try {
      const history = await historyOf(app);
      const commits = await history.commits(file, app.branch);
      if (commits.length === 0) return { ok: false, message: `No history for ${file} on ${app.branch}. Check the path and the branch.` };
      for (const c of commits.slice(0, 5)) {
        const [s] = await history.sessions(c);
        if (s) return { ok: true, message: `Works. ${file} was last written in a ${s.info.agent} session, in commit ${c.sha.slice(0, 7)}.` };
      }
      return { ok: false, message: `I can read ${file}, but its last ${Math.min(5, commits.length)} commits have no Entire session. Apologies will say so.` };
    } catch (e) {
      return { ok: false, message: e instanceof SetupProblem ? e.message : "That service didn't answer. Try again in a minute." };
    }
  },
});
