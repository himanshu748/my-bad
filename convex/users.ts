import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { components, internal } from "./_generated/api";
import { internalMutation, mutation, type MutationCtx, query, type QueryCtx } from "./_generated/server";

/** Called by Convex Auth when someone signs up. */
export const createUser = internalMutation({
  args: { method: v.object({ name: v.literal("usernamePassword"), profile: v.object({}) }) },
  returns: v.id("users"),
  handler: async (ctx) => await ctx.db.insert("users", {}),
});

/** Every signed-in function starts here, so no caller can pass a user id. */
export async function requireUser(ctx: QueryCtx | MutationCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError({ code: "SIGNED_OUT", message: "Sign in to do that." });
  return userId as Id<"users">;
}

export const me = query({
  args: {},
  handler: async (ctx) => ({ username: await ctx.runQuery(components.authUsername.public.getUsername, { userId: await requireUser(ctx) }) }),
});

/** Asks for the password again, then takes everything with it. */
export const deleteAccount = mutation({
  args: { password: v.string() },
  returns: v.union(v.null(), v.literal("WRONG_PASSWORD"), v.literal("RATE_LIMITED")),
  handler: async (ctx, { password }) => {
    const userId = await requireUser(ctx);
    const check = await ctx.runMutation(components.authPassword.public.verifyPassword, { userId, password });
    if (!check.success) return check.userError.error === "RATE_LIMITED" ? "RATE_LIMITED" : "WRONG_PASSWORD";
    for (const app of await ctx.db.query("apps").withIndex("by_owner", (q) => q.eq("ownerId", userId)).collect()) {
      await ctx.db.delete(app._id);
      await ctx.scheduler.runAfter(0, internal.maintenance.removeAppData, { appId: app._id });
    }
    for (const chat of await ctx.db.query("chats").withIndex("by_user", (q) => q.eq("userId", userId)).collect()) await ctx.db.delete(chat._id);
    for (const code of await ctx.db.query("linkCodes").withIndex("by_user", (q) => q.eq("userId", userId)).collect()) await ctx.db.delete(code._id);
    await ctx.runMutation(components.authUsername.public.deleteUsername, { userId });
    const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId });
    await ctx.runMutation(components.auth.public.revokeSessions, { sessionIds: sessions.map((s) => s.sessionId) });
    await ctx.db.delete(userId);
    return null;
  },
});
