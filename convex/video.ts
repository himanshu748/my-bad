import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { type ActionCtx, internalAction, internalMutation, internalQuery, mutation } from "./_generated/server";
import { timedFetch } from "./lib/http";
import { siteUrl } from "./lib/words";
import { report } from "./lib/report";
import { latestApology, listeners, log } from "./model";
import { requireUser } from "./users";

/**
 * "Say it to my face": the apology as a short talking video from Hedra.
 * It costs money per second, so it is off without a key, only the owner can
 * ask, one is made per crash, and a daily cap stops the rest.
 */

const API = "https://api.hedra.com/v3";
const VOICE_MODEL = "elevenlabs-flash-v2";
const FACE_MODEL = "hedra-avatar";
const MAX_CHARS = 280;
/** 540p is 2.5 cents a second; speech runs near 14 characters a second. */
export const estimateCents = (chars: number) => Math.ceil((chars / 14) * 2.5 + chars * 0.01 + 1);
const dailyCap = () => Number(process.env.HEDRA_DAILY_CENTS ?? 100);
const today = () => new Date().toISOString().slice(0, 10);

export function spoken(body: string): string {
  let out = "";
  for (const sentence of body.split(/(?<=[.!?])\s+/)) {
    if ((out + sentence).length > MAX_CHARS) break;
    out += `${out ? " " : ""}${sentence}`;
  }
  return out || body.slice(0, MAX_CHARS);
}

export const make = mutation({
  args: { incidentId: v.id("incidents") },
  returns: v.null(),
  handler: async (ctx, { incidentId }) => {
    const userId = await requireUser(ctx);
    const incident = await ctx.db.get(incidentId);
    if (!incident || incident.ownerId !== userId) throw new ConvexError({ code: "NOT_FOUND", message: "That apology isn't yours." });
    if (!process.env.HEDRA_API_KEY) throw new ConvexError({ code: "NOT_LIVE", message: "Video isn't set up on this deployment." });
    if (incident.video && incident.video.status !== "failed") return null;
    const apology = await latestApology(ctx, incidentId);
    if (!apology) throw new ConvexError({ code: "NOT_READY", message: "There's no apology to read out yet." });
    const text = spoken(apology.body);
    const cents = estimateCents(text.length);
    const day = today();
    const spent = await ctx.db.query("spend").withIndex("by_day", (q) => q.eq("day", day)).unique();
    if ((spent?.cents ?? 0) + cents > dailyCap()) throw new ConvexError({ code: "BUDGET", message: "Today's video budget is used up. Try tomorrow." });
    // Counted before the call, so two clicks can't both slip under the cap.
    if (spent) await ctx.db.patch(spent._id, { cents: spent.cents + cents });
    else await ctx.db.insert("spend", { day, cents });
    await ctx.db.patch(incidentId, { video: { status: "voice", costCents: cents } });
    await ctx.scheduler.runAfter(0, internal.video.voice, { incidentId, text });
    return null;
  },
});

// Hedra's JSON: every field is checked where it is read.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

async function hedra(path: string, init: RequestInit = {}): Promise<Json> {
  const res = await timedFetch(`${API}${path}`, { ...init, headers: { Authorization: `Key ${process.env.HEDRA_API_KEY}`, ...(init.headers as Record<string, string> | undefined) } }, 30_000);
  const text = await res.text();
  if (!res.ok) throw new Error(`Hedra ${path.split("?")[0]} answered ${res.status}: ${text.slice(0, 160)}`);
  return text ? (JSON.parse(text) as Json) : {};
}
const submit = async (model: string, input: object): Promise<string> => {
  const ack = await hedra(`/models/${model}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input }) });
  if (typeof ack.job_id !== "string") throw new Error("Hedra accepted the job without an id");
  return ack.job_id;
};

async function guarded(ctx: ActionCtx, incidentId: Id<"incidents">, work: () => Promise<void>) {
  try {
    await work();
  } catch (e) {
    const message = e instanceof Error ? e.message : "unknown";
    await report("VideoFailed", message);
    await ctx.runMutation(internal.video.set, { incidentId, status: "failed", error: "Hedra couldn't make this one." });
  }
}

export const voice = internalAction({
  args: { incidentId: v.id("incidents"), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { incidentId, text }) => {
    await guarded(ctx, incidentId, async () => {
      let voiceId = process.env.HEDRA_VOICE_ID;
      if (!voiceId) {
        const list = await hedra(`/models/${VOICE_MODEL}/voices`);
        const first = ((list.voices ?? list.data ?? list.items ?? []) as Json[])[0];
        voiceId = first?.voice_id ?? first?.id;
      }
      if (!voiceId) throw new Error("no voice available");
      const jobId = await submit(VOICE_MODEL, { text, voice_id: voiceId });
      await ctx.scheduler.runAfter(3_000, internal.video.poll, { incidentId, jobId, stage: "voice", tries: 0 });
    });
    return null;
  },
});

export const poll = internalAction({
  args: { incidentId: v.id("incidents"), jobId: v.string(), stage: v.union(v.literal("voice"), v.literal("face")), tries: v.number() },
  returns: v.null(),
  handler: async (ctx, { incidentId, jobId, stage, tries }) => {
    await guarded(ctx, incidentId, async () => {
      const job = await hedra(`/jobs/${encodeURIComponent(jobId)}`);
      if (job.status === "FAILED") throw new Error(`job failed: ${JSON.stringify(job.error ?? {}).slice(0, 160)}`);
      if (job.status !== "COMPLETED") {
        if (tries > 90) throw new Error("job took too long");
        // Never resubmit: a second job is a second charge.
        await ctx.scheduler.runAfter(tries < 10 ? 4_000 : 10_000, internal.video.poll, { incidentId, jobId, stage, tries: tries + 1 });
        return;
      }
      const output = (job.outputs as Json[] | undefined)?.[0];
      if (output?.status !== "COMPLETED") throw new Error("job finished without an output");
      if (stage === "voice") {
        const picture = await fetch(`${siteUrl()}/baker.png`);
        if (!picture.ok) throw new Error("couldn't load the baker's portrait");
        const form = new FormData();
        form.append("file", new File([await picture.blob()], "baker.png", { type: "image/png" }));
        const portrait = await hedra("/files", { method: "POST", body: form });
        const next = await submit(FACE_MODEL, {
          start_image: { source: "url", url: portrait.url },
          audio: { source: "asset", asset_id: output.asset_id },
          prompt: "A small robot baker looks into the camera and apologises sincerely, slightly embarrassed, blinking and tilting its head.",
          aspect_ratio: "1:1",
          resolution: "540p",
        });
        await ctx.runMutation(internal.video.set, { incidentId, status: "face" });
        await ctx.scheduler.runAfter(8_000, internal.video.poll, { incidentId, jobId: next, stage: "face", tries: 0 });
        return;
      }
      // Hedra's links expire, so the clip is copied.
      const clip = await fetch(output.url as string);
      if (!clip.ok) throw new Error(`download answered ${clip.status}`);
      const storageId = await ctx.storage.store(new Blob([await clip.arrayBuffer()], { type: "video/mp4" }));
      await ctx.runMutation(internal.video.set, { incidentId, status: "ready", storageId });
      await ctx.runAction(internal.cake.sendVideo, { incidentId });
    });
    return null;
  },
});

export const set = internalMutation({
  args: { incidentId: v.id("incidents"), status: v.union(v.literal("face"), v.literal("ready"), v.literal("failed")), storageId: v.optional(v.id("_storage")), error: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { incidentId, status, storageId, error }) => {
    const incident = await ctx.db.get(incidentId);
    if (!incident?.video) {
      if (storageId) await ctx.storage.delete(storageId);
      return null;
    }
    await ctx.db.patch(incidentId, { video: { status, costCents: incident.video.costCents, ...(storageId ? { storageId } : {}), ...(error ? { error } : {}) } });
    if (status === "ready") await log(ctx, incidentId, "video", "Said it to your face");
    return null;
  },
});

export const toSend = internalQuery({
  args: { incidentId: v.id("incidents") },
  handler: async (ctx, { incidentId }) => {
    const incident = await ctx.db.get(incidentId);
    const storageId = incident?.video?.storageId;
    return incident && storageId ? { storageId, spaceIds: (await listeners(ctx, incident)).map((c) => c.spaceId) } : null;
  },
});
