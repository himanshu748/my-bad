import { shade } from "../../shared/cake/relief";
import { bake, type Baked, type CakeSpec } from "./bake";

/** Lights a baked cake on the CPU, with one fixed lamp. */
export function flatten(baked: Baked, canvas: HTMLCanvasElement): void {
  const { w, h, relief: { data: n } } = baked;
  const height = new Float32Array(w * h);
  const normal = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const x = n[i * 4]! / 127.5 - 1, y = n[i * 4 + 1]! / 127.5 - 1;
    normal[i * 3] = x;
    normal[i * 3 + 1] = y;
    normal[i * 3 + 2] = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    height[i] = n[i * 4 + 2]! / 255;
  }
  canvas.width = w;
  canvas.height = h;
  const pixels = shade(baked.albedo.getContext("2d")!.getImageData(0, 0, w, h).data, { w, h, height, normal });
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
}

/** Saves the cake as a picture on the box's pink. */
export async function cakePicture(spec: CakeSpec): Promise<void> {
  const cake = document.createElement("canvas");
  flatten(await bake(spec, 1400), cake);
  const card = document.createElement("canvas");
  card.width = cake.width + 160;
  card.height = cake.height + 160;
  const ctx = card.getContext("2d")!;
  ctx.fillStyle = "#f9bccb";
  ctx.fillRect(0, 0, card.width, card.height);
  ctx.drawImage(cake, 80, 80);
  const blob = await new Promise<Blob>((done, no) => card.toBlob((b) => (b ? done(b) : no(new Error("no picture"))), "image/png"));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${spec.text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cake"}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
