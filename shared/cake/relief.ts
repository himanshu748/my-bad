/** Turns the flat height layer into normals, and lights the cake. Pure maths. */

export interface Relief {
  w: number;
  h: number;
  /** Smoothed height, 0 to 1. */
  height: Float32Array;
  /** Unit normals, three floats per pixel. */
  normal: Float32Array;
}

/** Three box passes: close to a gaussian, and linear in the pixel count. */
export function blur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const a: Float32Array = src.slice();
  const b: Float32Array = new Float32Array(src.length);
  const r = Math.max(1, Math.round(radius));
  const norm = 1 / (2 * r + 1);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += a[row + Math.min(w - 1, Math.max(0, k))]!;
      for (let x = 0; x < w; x++) {
        b[row + x] = sum * norm;
        sum += a[row + Math.min(w - 1, x + r + 1)]! - a[row + Math.max(0, x - r)]!;
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += b[Math.min(h - 1, Math.max(0, k)) * w + x]!;
      for (let y = 0; y < h; y++) {
        a[y * w + x] = sum * norm;
        sum += b[Math.min(h - 1, y + r + 1) * w + x]! - b[Math.max(0, y - r) * w + x]!;
      }
    }
  }
  return a;
}

export function reliefFrom(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, scale = 1): Relief {
  const raw = new Float32Array(w * h);
  for (let i = 0; i < raw.length; i++) raw[i] = rgba[i * 4]! / 255;
  // A tight blur removes 8-bit steps, a wide one gives the icing its belly.
  const fine = blur(raw, w, h, 2 * scale);
  const wide = blur(raw, w, h, 6 * scale);
  const height = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) height[i] = fine[i]! * 0.45 + wide[i]! * 0.55;
  const normal = new Float32Array(raw.length * 3);
  const strength = 26 * scale;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const l = height[x > 0 ? i - 1 : i]!, r = height[x < w - 1 ? i + 1 : i]!;
      const u = height[y > 0 ? i - w : i]!, d = height[y < h - 1 ? i + w : i]!;
      const nx = (l - r) * strength, ny = (u - d) * strength;
      const len = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      normal[i * 3] = nx * len;
      normal[i * 3 + 1] = ny * len;
      normal[i * 3 + 2] = len;
    }
  }
  return { w, h, height, normal };
}

/** Lights the cake once, from the top left, for a still picture. */
export function shade(albedo: Uint8Array | Uint8ClampedArray, relief: Relief, light: [number, number, number] = [-0.45, -0.6, 0.66]): Uint8Array {
  const { w, h, height, normal } = relief;
  const out = new Uint8Array(w * h * 4);
  const ll = Math.hypot(...light);
  const lx = light[0] / ll, ly = light[1] / ll, lz = light[2] / ll;
  // Half vector between the light and a viewer straight above.
  const hl = Math.hypot(lx, ly, lz + 1);
  const hx = lx / hl, hy = ly / hl, hz = (lz + 1) / hl;
  const sx = Math.round(lx * 14), sy = Math.round(ly * 14);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const nx = normal[i * 3]!, ny = normal[i * 3 + 1]!, nz = normal[i * 3 + 2]!;
      const diffuse = Math.max(0, nx * lx + ny * ly + nz * lz);
      const spec = Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), 60);
      const qx = Math.min(w - 1, Math.max(0, x + sx)), qy = Math.min(h - 1, Math.max(0, y + sy));
      const shadow = Math.min(1, Math.max(0, (height[qy * w + qx]! - height[i]!) * 1.9));
      const lit = (0.5 + diffuse * 0.76) * (1 - shadow * 0.42);
      const shine = spec * 70 * (1 - shadow);
      const a = albedo[i * 4 + 3]!;
      out[i * 4] = Math.min(255, albedo[i * 4]! * lit + shine);
      out[i * 4 + 1] = Math.min(255, albedo[i * 4 + 1]! * lit + shine * 0.98);
      out[i * 4 + 2] = Math.min(255, albedo[i * 4 + 2]! * (lit * 0.94 + 0.06) + shine * 0.95);
      out[i * 4 + 3] = a;
    }
  }
  return out;
}
