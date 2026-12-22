import { reliefFrom } from "../../shared/cake/relief";

/** Packs normals and height into one texture, off the main thread. */
self.onmessage = (e: MessageEvent<{ id: number; pixels: Uint8ClampedArray; w: number; h: number; scale: number }>) => {
  const { id, pixels, w, h, scale } = e.data;
  const { height, normal } = reliefFrom(pixels, w, h, scale);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = normal[i * 3]! * 127.5 + 127.5;
    out[i * 4 + 1] = normal[i * 3 + 1]! * 127.5 + 127.5;
    out[i * 4 + 2] = height[i]! * 255;
    out[i * 4 + 3] = 255;
  }
  self.postMessage({ id, out }, { transfer: [out.buffer] });
};
