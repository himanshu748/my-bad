/**
 * The apology cake, as two SVG layers that share one geometry:
 *
 * - `albedo`: flat colours, no shading
 * - `height`: a greyscale relief, white is tallest
 *
 * `relief.ts` turns the pair into a lit picture. The browser lights it in
 * WebGL so the shine follows the pointer; the server lights it once and sends
 * the PNG to the chat. Same art, one source.
 */

export const CAKE_W = 1200;
export const CAKE_H = 900;

export const ICING_FONT = "Sofia";

export type Gel = "red" | "blue" | "green";
export const GELS: Record<Gel, { ink: string; trim: string; rose: string }> = {
  red: { ink: "#c80f2a", trim: "#f7a8bd", rose: "#e8325a" },
  blue: { ink: "#1238b8", trim: "#a9c8f5", rose: "#2f6be0" },
  green: { ink: "#0c6b34", trim: "#b5e2b0", rose: "#2e9e57" },
};

export interface CakeOptions {
  /** Lines of icing, already wrapped (see `iceLines`). */
  lines: string[];
  gel?: Gel;
  /** 0 to 6 slices already eaten, taken from the bottom right. */
  eaten?: number;
  /** Any string; decides where sprinkles land and how the piping wobbles. */
  seed?: string;
  /** Font family name for the icing script. */
  font?: string;
}

/** Small deterministic generator (mulberry32) so a cake always looks the same. */
export function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Splits a message into at most four icing lines that fit the cake. */
export function iceLines(message: string, maxLines = 4): string[] {
  const words = message.replace(/\s+/g, " ").trim().slice(0, 90).split(" ").filter(Boolean);
  if (words.length === 0) return ["My bad"];
  const total = words.join(" ").length;
  const target = Math.max(9, Math.ceil(total / Math.min(maxLines, Math.max(1, Math.round(total / 13)))));
  const lines: string[] = [];
  let line = "";
  for (const raw of words) {
    const word = raw.length > 20 ? `${raw.slice(0, 19)}…` : raw;
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > target + 2 && lines.length < maxLines - 1) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Font size that fits the longest line and the number of lines. */
export function iceSize(lines: string[]): number {
  const longest = Math.max(...lines.map((l) => l.length), 4);
  const byWidth = 860 / (longest * 0.5);
  const byHeight = 560 / (lines.length * 1.12);
  return Math.round(Math.min(210, byWidth, byHeight));
}

interface Box { x: number; y: number; w: number; h: number }
const CAKE: Box = { x: 78, y: 78, w: 1044, h: 744 };
const COLS = 4;
const ROWS = 3;

/** Slices leave in this order, so the message is eaten last. */
const EAT_ORDER = [
  [3, 2], [2, 2], [3, 1], [1, 2], [0, 2], [3, 0],
] as const;

function eatenRects(eaten: number): Box[] {
  const w = CAKE.w / COLS;
  const h = CAKE.h / ROWS;
  return EAT_ORDER.slice(0, Math.max(0, Math.min(eaten, EAT_ORDER.length))).map(([c, r]) => {
    // Outer edges reach past the piping; inner ones overlap a hair so no seam shows.
    const x0 = CAKE.x + c * w - (c === 0 ? 16 : 0), y0 = CAKE.y + r * h - (r === 0 ? 16 : 0);
    const x1 = CAKE.x + (c + 1) * w + (c === COLS - 1 ? 16 : 1), y1 = CAKE.y + (r + 1) * h + (r === ROWS - 1 ? 16 : 1);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  });
}

/** One piped shell: a fat teardrop with ridges, pointing along +x. */
function shell(mode: "albedo" | "height", trim: string, s: number): string {
  const body = `M ${-30 * s} 0 C ${-30 * s} ${-26 * s}, ${6 * s} ${-28 * s}, ${22 * s} ${-9 * s} C ${32 * s} ${-3 * s}, ${36 * s} 0, ${40 * s} 0 C ${36 * s} 0, ${32 * s} ${3 * s}, ${22 * s} ${9 * s} C ${6 * s} ${28 * s}, ${-30 * s} ${26 * s}, ${-30 * s} 0 Z`;
  if (mode === "albedo") return `<path d="${body}" fill="${trim}"/>`;
  const ridge = (y: number, o: number) =>
    `<path d="M ${-26 * s} ${y * 0.5 * s} C ${-12 * s} ${y * 1.15 * s}, ${8 * s} ${y * s}, ${32 * s} ${y * 0.08 * s}" stroke="#000" stroke-opacity="${o}" stroke-width="${3.6 * s}" fill="none" stroke-linecap="round"/>`;
  return `<g><path d="${body}" fill="url(#shell)"/>${ridge(-15, 0.3)}${ridge(-5, 0.34)}${ridge(5, 0.34)}${ridge(15, 0.3)}</g>`;
}

function border(mode: "albedo" | "height", trim: string): string {
  const step = 46;
  const s = 1.02;
  const out: string[] = [];
  const inset = 20;
  const x0 = CAKE.x + inset, y0 = CAKE.y + inset, x1 = CAKE.x + CAKE.w - inset, y1 = CAKE.y + CAKE.h - inset;
  const run = (ax: number, ay: number, bx: number, by: number, rot: number) => {
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.round(len / step);
    for (let i = n - 1; i >= 0; i--) {
      const t = (i + 0.5) / n;
      out.push(`<g transform="translate(${(ax + (bx - ax) * t).toFixed(1)} ${(ay + (by - ay) * t).toFixed(1)}) rotate(${rot})">${shell(mode, trim, s)}</g>`);
    }
  };
  run(x0, y0, x1, y0, 0);
  run(x1, y0, x1, y1, 90);
  run(x1, y1, x0, y1, 180);
  run(x0, y1, x0, y0, 270);
  // A dollop closes each corner.
  for (const [x, y, r] of [[x0, y0, 45], [x1, y0, 135], [x1, y1, 225], [x0, y1, 315]] as const) {
    out.push(`<g transform="translate(${x} ${y}) rotate(${r})">${shell(mode, trim, 0.98)}</g>`);
  }
  return out.join("");
}

function rose(mode: "albedo" | "height", x: number, y: number, r: number, colour: string, rand: () => number): string {
  const out: string[] = [];
  const turn = rand() * 360;
  const leaf = (rot: number) => {
    const d = `M 0 0 C ${r * 0.5} ${-r * 0.42}, ${r * 1.2} ${-r * 0.36}, ${r * 1.62} 0 C ${r * 1.2} ${r * 0.36}, ${r * 0.5} ${r * 0.42}, 0 0 Z`;
    return mode === "albedo"
      ? `<path transform="rotate(${rot})" d="${d}" fill="#4aa64f"/>`
      : `<g transform="rotate(${rot})"><path d="${d}" fill="#a8a8a8"/><path d="M ${r * 0.5} 0 L ${r * 1.5} 0" stroke="#5a5a5a" stroke-width="4" stroke-linecap="round"/></g>`;
  };
  out.push(leaf(turn), leaf(turn + 142), leaf(turn + 230));
  const rings = [
    { n: 6, d: 0.6, s: 0.56, g: 150 },
    { n: 5, d: 0.36, s: 0.44, g: 190 },
    { n: 3, d: 0.15, s: 0.32, g: 225 },
  ];
  rings.forEach((ring, k) => {
    for (let i = 0; i < ring.n; i++) {
      const a = ((turn + k * 27 + (i * 360) / ring.n) * Math.PI) / 180;
      const px = Math.cos(a) * r * ring.d, py = Math.sin(a) * r * ring.d;
      const rr = r * ring.s;
      if (mode === "albedo") out.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rr.toFixed(1)}" fill="${colour}"/>`);
      else {
        const v = ring.g;
        out.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rr.toFixed(1)}" fill="rgb(${v - 70},${v - 70},${v - 70})"/>`,
          `<circle cx="${(px * 0.82).toFixed(1)}" cy="${(py * 0.82).toFixed(1)}" r="${(rr * 0.84).toFixed(1)}" fill="rgb(${v},${v},${v})"/>`);
      }
    }
  });
  return `<g transform="translate(${x} ${y})">${out.join("")}</g>`;
}

function sprinkles(mode: "albedo" | "height", rand: () => number): string {
  const colours = ["#ffd21f", "#1238b8", "#e8325a", "#4aa64f", "#ff7a1a"];
  const out: string[] = [];
  for (let i = 0; i < 74; i++) {
    const side = rand();
    const t = rand();
    const depth = 66 + Math.pow(rand(), 1.8) * 92;
    let x: number, y: number;
    if (side < 0.33) { x = CAKE.x + 70 + t * (CAKE.w - 140); y = CAKE.y + depth; }
    else if (side < 0.66) { x = CAKE.x + 70 + t * (CAKE.w - 140); y = CAKE.y + CAKE.h - depth; }
    else if (side < 0.83) { x = CAKE.x + depth; y = CAKE.y + 70 + t * (CAKE.h - 140); }
    else { x = CAKE.x + CAKE.w - depth; y = CAKE.y + 70 + t * (CAKE.h - 140); }
    const rot = (rand() * 180).toFixed(0);
    const c = colours[Math.floor(rand() * colours.length)]!;
    out.push(`<rect x="-9" y="-3" width="18" height="6" rx="3" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot})" fill="${mode === "albedo" ? c : "#8c8c8c"}"/>`);
  }
  return out.join("");
}

/** Long shallow strokes a palette knife leaves in buttercream. */
function knife(rand: () => number): string {
  const out: string[] = [];
  for (let i = 0; i < 46; i++) {
    const y = CAKE.y + rand() * CAKE.h;
    const x = CAKE.x - 60 + rand() * CAKE.w * 0.7;
    const w = 260 + rand() * 520;
    const dip = -26 + rand() * 52;
    const v = rand() > 0.5 ? 255 : 0;
    out.push(`<path d="M ${x.toFixed(0)} ${y.toFixed(0)} q ${(w / 2).toFixed(0)} ${dip.toFixed(0)} ${w.toFixed(0)} ${(dip * 0.3).toFixed(0)}" stroke="rgb(${v},${v},${v})" stroke-opacity="${(0.03 + rand() * 0.05).toFixed(3)}" stroke-width="${(10 + rand() * 34).toFixed(0)}" fill="none" stroke-linecap="round"/>`);
  }
  return out.join("");
}

function icing(mode: "albedo" | "height", o: Required<CakeOptions>): string {
  const size = iceSize(o.lines);
  const lh = size * 1.1;
  const top = CAKE_H / 2 - ((o.lines.length - 1) * lh) / 2 + size * 0.3;
  const rand = rng(`${o.seed}:ice`);
  const paint = mode === "albedo" ? GELS[o.gel].ink : "#e6e6e6";
  const weight = Math.max(3, size * 0.045);
  return o.lines
    .map((line, i) => {
      const tilt = (rand() - 0.5) * 1.6;
      return `<text x="${CAKE_W / 2}" y="${(top + i * lh).toFixed(1)}" transform="rotate(${(-2.2 + tilt).toFixed(2)} ${CAKE_W / 2} ${CAKE_H / 2})" text-anchor="middle" font-family="${esc(o.font)}" font-size="${size}" fill="${paint}" stroke="${paint}" stroke-width="${weight.toFixed(1)}" stroke-linejoin="round" stroke-linecap="round">${esc(line)}</text>`;
    })
    .join("");
}

/** Where a slice was taken: bare tray, a sponge edge and a few crumbs. */
function cuts(mode: "albedo" | "height", eaten: number, rand: () => number): string {
  const out: string[] = [];
  const isA = mode === "albedo";
  const gone = eatenRects(eaten);
  for (const b of gone) {
    out.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${isA ? "#17171c" : "#0a0a0a"}"/>`);
  }
  // Sponge shows on edges that still touch cake (above and to the left).
  const has = (x: number, y: number) => gone.some((g) => x > g.x && x < g.x + g.w && y > g.y && y < g.y + g.h);
  const inside = (x: number, y: number) => x > CAKE.x && x < CAKE.x + CAKE.w && y > CAKE.y && y < CAKE.y + CAKE.h;
  const band = (x: number, y: number, w: number, h: number) => {
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${isA ? "#e7b765" : "#343434"}"/>`);
    const along = Math.max(w, h);
    for (let i = 0; i < along / 7; i++) {
      const t = rand(), u = rand(), r = 1.4 + rand() * 2.6, dark = rand() > 0.5;
      out.push(`<circle cx="${(x + (w > h ? t : u) * w).toFixed(1)}" cy="${(y + (w > h ? u : t) * h).toFixed(1)}" r="${r.toFixed(1)}" fill="${isA ? (dark ? "#c98f3c" : "#f3d08d") : dark ? "#181818" : "#4a4a4a"}"/>`);
    }
    const cream = w > h ? [x, y + h * 0.44, w, 6] : [x + w * 0.44, y, 6, h];
    out.push(`<rect x="${cream[0]}" y="${cream[1]}" width="${cream[2]}" height="${cream[3]}" fill="${isA ? "#fffaf0" : "#404040"}"/>`);
  };
  for (const b of gone) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (inside(cx, b.y - 20) && !has(cx, b.y - 20)) band(b.x, b.y, b.w, 26);
    if (inside(b.x - 20, cy) && !has(b.x - 20, cy)) band(b.x, b.y, 18, b.h);
  }
  for (const b of gone) {
    for (let i = 0; i < 12; i++) {
      const cx = b.x + 34 + rand() * (b.w - 60), cy = b.y + 40 + rand() * (b.h - 66);
      const r = 1.6 + Math.pow(rand(), 2) * 7, pale = rand() > 0.7;
      out.push(`<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${r.toFixed(1)}" ry="${(r * (0.6 + rand() * 0.4)).toFixed(1)}" fill="${isA ? (pale ? "#fffaf0" : "#e0ac59") : "#3c3c3c"}"/>`);
    }
  }
  return out.join("");
}

export function cakeSvg(mode: "albedo" | "height", options: CakeOptions, fontCss = ""): string {
  const o: Required<CakeOptions> = {
    gel: "red", eaten: 0, seed: options.lines.join(" "), font: ICING_FONT, ...options,
  };
  const { trim, rose: roseColour } = GELS[o.gel];
  const deco = rng(`${o.seed}:deco`);
  const isH = mode === "height";
  const frosting = isH ? "#5c5c5c" : "#fffdf8";
  const tray = isH ? "#0a0a0a" : "#17171c";
  const rim = isH ? "#3a3a3a" : "#24242b";
  const parts = [
    `<rect x="14" y="14" width="${CAKE_W - 28}" height="${CAKE_H - 28}" rx="46" fill="${rim}"/>`,
    `<rect x="34" y="34" width="${CAKE_W - 68}" height="${CAKE_H - 68}" rx="34" fill="${tray}"/>`,
    `<rect x="${CAKE.x}" y="${CAKE.y}" width="${CAKE.w}" height="${CAKE.h}" rx="22" fill="${frosting}"/>`,
    isH ? `<g clip-path="url(#top)">${knife(rng(`${o.seed}:knife`))}</g>` : "",
    border(mode, trim),
    sprinkles(mode, rng(`${o.seed}:sprinkle`)),
    rose(mode, CAKE.x + 92, CAKE.y + 96, 58, roseColour, deco),
    rose(mode, CAKE.x + 178, CAKE.y + 72, 38, "#ffd21f", deco),
    rose(mode, CAKE.x + CAKE.w - 96, CAKE.y + CAKE.h - 98, 60, roseColour, deco),
    rose(mode, CAKE.x + CAKE.w - 190, CAKE.y + CAKE.h - 72, 36, "#ffd21f", deco),
    icing(mode, o),
    cuts(mode, o.eaten, rng(`${o.seed}:crumb`)),
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CAKE_W}" height="${CAKE_H}" viewBox="0 0 ${CAKE_W} ${CAKE_H}">${fontCss ? `<style>${fontCss}</style>` : ""}<defs><radialGradient id="shell" cx="0.36" cy="0.5" r="0.66"><stop offset="0" stop-color="#e4e4e4"/><stop offset="0.6" stop-color="#b4b4b4"/><stop offset="1" stop-color="#5e5e5e"/></radialGradient><clipPath id="top"><rect x="${CAKE.x}" y="${CAKE.y}" width="${CAKE.w}" height="${CAKE.h}" rx="22"/></clipPath></defs>${isH ? `<rect width="${CAKE_W}" height="${CAKE_H}" fill="#000"/>` : ""}${parts.join("")}</svg>`;
}
