/** Draws the pictures that link previews show: public/cards/<id>.jpg and public/og.png. Needs the dev server for its fonts. */
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { Resvg } from "@resvg/resvg-js";
import { openBrowser } from "./browser.mjs";

const { cakeSvg, iceLines, CAKE_W } = await import("../shared/cake/art.ts");
const { SOFIA_TTF_BASE64 } = await import("../shared/cake/font.ts");
const { reliefFrom, shade } = await import("../shared/cake/relief.ts");
const { encodePng } = await import("../shared/cake/png.ts");
const { MISTAKES } = await import("../shared/mistakes.ts");

writeFileSync("/tmp/sofia.ttf", Buffer.from(SOFIA_TTF_BASE64, "base64"));
mkdirSync("public/cards", { recursive: true });
const opts = { font: { fontFiles: ["/tmp/sofia.ttf"], loadSystemFonts: false }, fitTo: { mode: "width", value: 900 } };
const cake = (text, seed) => {
  const layer = (m) => new Resvg(cakeSvg(m, { lines: iceLines(text), seed }), opts).render();
  const a = layer("albedo"), h = layer("height");
  return Buffer.from(encodePng(shade(a.pixels, reliefFrom(h.pixels, h.width, h.height, 900 / CAKE_W)), a.width, a.height, (r) => deflateSync(r))).toString("base64");
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(process.env.BASE ?? "http://localhost:5173/nope");
await page.waitForTimeout(800);
const draw = async (title, png, path) => {
  await page.evaluate(async ([title, png]) => {
    document.body.innerHTML = `<div style="position:fixed;inset:0;background:#f9bccb;overflow:hidden"><img src="data:image/png;base64,${png}" style="position:absolute;right:-70px;top:104px;width:590px;transform:rotate(5deg);filter:drop-shadow(0 28px 24px #6b1e3a70)"><div style="position:absolute;left:56px;top:0;bottom:0;width:590px;display:flex;flex-direction:column;justify-content:center;gap:26px"><p class="shout" style="font-size:${title.length > 48 ? 72 : 88}px;text-wrap:balance">${title}</p><p class="squeeze" style="font-size:40px;color:#c80f2a">Would you forgive it?</p></div></div>`;
    await document.fonts.ready;
    await document.querySelector("img").decode();
  }, [title, png]);
  await page.screenshot(path.endsWith("jpg") ? { path, type: "jpeg", quality: 82 } : { path });
};
const only = process.argv[2];
for (const m of MISTAKES) if (!only || only === m.id) await draw(esc(m.title), cake(m.icing, m.id), `public/cards/${m.id}.jpg`);
if (!only) await draw("Real mistakes made by AI", cake("Sorry about the glue", "glue-pizza"), "public/og.png");
await browser.close();
