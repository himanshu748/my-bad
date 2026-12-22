"use node";

import "./lib/fromBase64"; // has to stay above the .wasm import
import { deflateSync } from "node:zlib";
import { Photon } from "@photon-ai/api/2026-07-01";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { v } from "convex/values";
import { CAKE_W, cakeSvg, type Gel, ICING_FONT, iceLines } from "../shared/cake/art";
import { SOFIA_TTF_BASE64 } from "../shared/cake/font";
import { encodePng } from "../shared/cake/png";
import { reliefFrom, shade } from "../shared/cake/relief";
import wasm from "../node_modules/@resvg/resvg-wasm/index_bg.wasm";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { internalAction } from "./_generated/server";
import { photon, photonReady } from "./photon";
import { report } from "./lib/report";

let ready: Promise<void> | undefined;
const WIDTH = 1000;

export async function bakePng(message: string, gel: Gel, seed: string): Promise<Uint8Array<ArrayBuffer>> {
  ready ??= initWasm(wasm as WebAssembly.Module);
  await ready;
  const font = new Uint8Array(Buffer.from(SOFIA_TTF_BASE64, "base64"));
  const draw = (mode: "albedo" | "height") => {
    const r = new Resvg(cakeSvg(mode, { lines: iceLines(message), gel, seed }), {
      font: { fontBuffers: [font], loadSystemFonts: false, defaultFontFamily: ICING_FONT },
      fitTo: { mode: "width", value: WIDTH },
      // A cake box behind it, so the corners don't turn black in a chat.
      ...(mode === "albedo" ? { background: "#f9bccb" } : {}),
    });
    const img = r.render();
    const out = { pixels: img.pixels.slice(), w: img.width, h: img.height };
    img.free();
    r.free();
    return out;
  };
  const albedo = draw("albedo");
  const height = draw("height");
  const lit = shade(albedo.pixels, reliefFrom(height.pixels, height.w, height.h, WIDTH / CAKE_W));
  return new Uint8Array(encodePng(lit, albedo.w, albedo.h, (raw) => deflateSync(raw, { level: 7 })));
}

/** Bakes the cake, texts it, then lets the words follow. */
export const deliver = internalAction({
  args: { apologyId: v.id("apologies") },
  returns: v.null(),
  handler: async (ctx, { apologyId }) => {
    try {
      const order = await ctx.runQuery(internal.incidents.cakeOrder, { apologyId });
      if (order) {
        const png = await bake(ctx, apologyId, order);
        if (photonReady()) await sendPicture(ctx, order.spaceIds, new File([png], "apology.png", { type: "image/png" }));
      }
    } catch (e) {
      // A cake is a nice touch. The words are the point, so they still go.
      await report("CakeFailed", e instanceof Error ? e.message : "unknown");
    }
    await ctx.runMutation(internal.investigate.deliverWords, { apologyId });
    return null;
  },
});

/** Makes sure a published apology has its picture for link previews. */
export const bakeOnly = internalAction({
  args: { apologyId: v.id("apologies") },
  returns: v.null(),
  handler: async (ctx, { apologyId }) => {
    const order = await ctx.runQuery(internal.incidents.cakeOrder, { apologyId });
    if (order && !order.cakeId) await bake(ctx, apologyId, order);
    return null;
  },
});

async function bake(ctx: ActionCtx, apologyId: Id<"apologies">, order: { icing: string; gel: Gel; seed: string }) {
  const png = await bakePng(order.icing, order.gel, order.seed);
  const cakeId = await ctx.storage.store(new Blob([png], { type: "image/png" }));
  await ctx.runMutation(internal.incidents.setCake, { apologyId, cakeId });
  return png;
}

export async function sendPicture(ctx: ActionCtx, spaceIds: string[], file: File) {
  if (spaceIds.length === 0) return;
  const api = new Photon({
    headers: { Authorization: `Bearer ${process.env.PHOTON_API_KEY!}` },
    ...(process.env.PHOTON_BASE_URL ? { baseUrl: process.env.PHOTON_BASE_URL } : {}),
  });
  const attachment = await api.projects.uploadAttachment({ path: { id: process.env.PHOTON_PROJECT_ID! }, body: file });
  for (const spaceId of spaceIds) await photon.sendMessage(ctx, { spaceId, content: { type: "attachment", attachmentId: attachment.id } });
}

export const sendVideo = internalAction({
  args: { incidentId: v.id("incidents") },
  returns: v.null(),
  handler: async (ctx, { incidentId }) => {
    const job = await ctx.runQuery(internal.video.toSend, { incidentId });
    const clip = job && (await ctx.storage.get(job.storageId));
    if (job && clip && photonReady()) await sendPicture(ctx, job.spaceIds, new File([clip], "apology.mp4", { type: "video/mp4" }));
    return null;
  },
});
