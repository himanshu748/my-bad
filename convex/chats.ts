import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { randomToken } from "./lib/crypto";
import { limits } from "./limits";
import { requireUser } from "./users";

const TTL = 15 * 60_000;

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    const chats = await ctx.db.query("chats").withIndex("by_user", (q) => q.eq("userId", userId)).take(10);
    return {
      chats: chats.map((c) => ({ id: c._id, platform: c.platform, lastMessageAt: c.lastMessageAt })),
      bot: process.env.TELEGRAM_BOT ?? null,
    };
  },
});

/** One code per person at a time, single use, 15 minutes. */
export const createCode = mutation({
  args: {},
  returns: v.object({ code: v.string(), expiresAt: v.number() }),
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    if (!(await limits.limit(ctx, "linkCode", { key: userId })).ok) throw new ConvexError({ code: "RATE_LIMITED", message: "Too many codes. Wait a few minutes." });
    for (const old of await ctx.db.query("linkCodes").withIndex("by_user", (q) => q.eq("userId", userId)).collect()) await ctx.db.delete(old._id);
    const code = randomToken(20);
    const expiresAt = Date.now() + TTL;
    await ctx.db.insert("linkCodes", { code, userId, expiresAt });
    return { code, expiresAt };
  },
});

export const unlink = mutation({
  args: { chatId: v.id("chats") },
  returns: v.null(),
  handler: async (ctx, { chatId }) => {
    const userId = await requireUser(ctx);
    const chat = await ctx.db.get(chatId);
    if (!chat || chat.userId !== userId) throw new ConvexError({ code: "NOT_FOUND", message: "That chat isn't linked to you." });
    await ctx.db.delete(chatId);
    return null;
  },
});
