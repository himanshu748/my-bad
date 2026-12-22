import { v } from "convex/values";
import { MISTAKES, RECORDINGS, byId, recordingPath, type Mistake, type Recording } from "../shared/mistakes";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { timedFetch } from "./lib/http";
import { findQuote } from "./lib/quotes";
import { readRecording } from "./lib/recording";

/**
 * Nothing gets into the game because we say so. For every card that comes from
 * a recording, the server opens the session in Entire's public checkpoint
 * store and looks for the quotes. Cards that fail are left out.
 */

type Recorded = Mistake & { source: Recording };
export const RECORDED = MISTAKES.filter((m): m is Recorded => m.source.kind === "recording");
export const fingerprint = (m: Recorded) => [RECORDINGS.commit, recordingPath(m.source), ...m.said].join("|");

const base = `https://raw.githubusercontent.com/${RECORDINGS.repo}/${RECORDINGS.commit}`;
const MAX = 8_000_000;

async function read(path: string): Promise<string> {
  const res = await timedFetch(`${base}/${path}`, { headers: { "User-Agent": "my-bad" } }, 25_000);
  if (!res.ok) throw new Error(`the recording answered ${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX) throw new Error("the recording is too long");
  return await res.text();
}

/** Opens each recording and writes down what it found. Safe to run any time. */
export const checkAll = internalAction({
  args: {},
  returns: v.object({ ok: v.number(), failed: v.array(v.object({ id: v.string(), problem: v.string() })) }),
  handler: async (ctx) => {
    let ok = 0;
    const failed: { id: string; problem: string }[] = [];
    // One at a time: a recording can be over a megabyte.
    for (const m of RECORDED) {
      const at = recordingPath(m.source);
      try {
        const [meta, raw] = [JSON.parse(await read(`${at}/metadata.json`)) as Record<string, unknown>, await read(`${at}/full.jsonl`)];
        const turns = readRecording(raw);
        const found = m.said.map((quote) => {
          const hit = findQuote(quote, turns);
          if (!hit) throw new Error(`the recording doesn't say "${quote}"`);
          return { quote, ...(hit.at ? { at: hit.at } : {}) };
        });
        const word = (x: unknown) => (typeof x === "string" && x !== "" ? x.replace(/\[.*$/, "").slice(0, 60) : undefined);
        await ctx.runMutation(internal.proof.record, { mistakeId: m.id, ok: true, found, agent: word(meta.agent), model: word(meta.model) });
        ok++;
      } catch (e) {
        const problem = e instanceof Error ? e.message : "unknown";
        failed.push({ id: m.id, problem });
        await ctx.runMutation(internal.proof.record, { mistakeId: m.id, ok: false, found: [], problem });
      }
    }
    if (failed.length > 0) console.error(`proof: ${failed.length} of ${RECORDED.length} recordings failed`, failed);
    return { ok, failed };
  },
});

export const record = internalMutation({
  args: {
    mistakeId: v.string(), ok: v.boolean(), found: v.array(v.object({ quote: v.string(), at: v.optional(v.string()) })),
    agent: v.optional(v.string()), model: v.optional(v.string()), problem: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { problem, ...p }) => {
    const m = byId.get(p.mistakeId);
    if (m?.source.kind !== "recording") return null;
    const old = await ctx.db.query("proofs").withIndex("by_mistake", (q) => q.eq("mistakeId", p.mistakeId)).unique();
    const print = fingerprint(m as Recorded);
    // GitHub having a bad minute doesn't unprove something: the commit is fixed.
    if (!p.ok && old?.ok && old.fingerprint === print) return null;
    const row = { ...p, fingerprint: print, checkedAt: Date.now(), ...(problem ? { problem } : {}) };
    if (old) await ctx.db.replace(old._id, row);
    else await ctx.db.insert("proofs", row);
    return null;
  },
});

/** The deploy key can run queries and mutations but not actions, so a deploy starts the check this way. */
export const start = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => { await ctx.scheduler.runAfter(0, internal.proof.checkAll, {}); return Date.now(); },
});
export const report = internalQuery({
  args: { since: v.number() },
  returns: v.object({ all: v.number(), ok: v.number(), checked: v.number(), problems: v.array(v.string()) }),
  handler: async (ctx, { since }) => {
    const rows = await ctx.db.query("proofs").take(200);
    const now = rows.filter((r) => r.checkedAt >= since);
    return { all: RECORDED.length, ok: (await proven(ctx)).size, checked: now.length, problems: now.filter((r) => !r.ok).map((r) => `${r.mistakeId}: ${r.problem ?? "unknown"}`) };
  },
});

/** The recorded cards that hold up, by id. */
export async function proven(ctx: QueryCtx) {
  const rows = await ctx.db.query("proofs").take(200);
  const good = new Map(RECORDED.map((m) => [m.id, fingerprint(m)]));
  return new Map(rows.filter((r) => r.ok && good.get(r.mistakeId) === r.fingerprint).map((r) => [r.mistakeId, r]));
}
