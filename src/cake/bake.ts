import { CAKE_H, CAKE_W, cakeSvg, type Gel, iceLines } from "../../shared/cake/art";
import { SOFIA_TTF_BASE64 } from "../../shared/cake/font";

/** Draws the two cake layers in the browser. */

export interface CakeSpec { text: string; gel: Gel; eaten: number; seed: string }
export interface Baked { albedo: HTMLCanvasElement; relief: ImageData; w: number; h: number }

// An SVG used as an image can't see the page's fonts, so it carries its own.
const FONT_CSS = `@font-face{font-family:"Sofia";src:url(data:font/ttf;base64,${SOFIA_TTF_BASE64})}`;

async function draw(mode: "albedo" | "height", spec: CakeSpec, w: number, h: number): Promise<HTMLCanvasElement> {
  const svg = cakeSvg(mode, { lines: iceLines(spec.text), gel: spec.gel, eaten: spec.eaten, seed: spec.seed }, FONT_CSS);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d", { willReadFrequently: mode === "height" })!.drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

let worker: Worker | undefined;
let next = 0;
const waiting = new Map<number, (out: Uint8ClampedArray<ArrayBuffer>) => void>();

function relief(pixels: Uint8ClampedArray, w: number, h: number): Promise<Uint8ClampedArray<ArrayBuffer>> {
  if (!worker) {
    worker = new Worker(new URL("./relief.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id: number; out: Uint8ClampedArray<ArrayBuffer> }>) => {
      waiting.get(e.data.id)?.(e.data.out);
      waiting.delete(e.data.id);
    };
  }
  const id = next++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker!.postMessage({ id, pixels, w, h, scale: w / CAKE_W }, { transfer: [pixels.buffer] });
  });
}

export async function bake(spec: CakeSpec, width: number): Promise<Baked> {
  const w = Math.round(width);
  const h = Math.round((width * CAKE_H) / CAKE_W);
  const [albedo, height] = await Promise.all([draw("albedo", spec, w, h), draw("height", spec, w, h)]);
  const pixels = height.getContext("2d")!.getImageData(0, 0, w, h).data;
  return { albedo, relief: new ImageData(await relief(pixels, w, h), w, h), w, h };
}
