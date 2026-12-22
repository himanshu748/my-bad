/** Draws public/og.png and public/baker.png. Needs the dev server for its fonts. */
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { Resvg } from "@resvg/resvg-js";
import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";

const { cakeSvg, iceLines, CAKE_W } = await import("../shared/cake/art.ts");
const { SOFIA_TTF_BASE64 } = await import("../shared/cake/font.ts");
const { reliefFrom, shade } = await import("../shared/cake/relief.ts");
const { encodePng } = await import("../shared/cake/png.ts");

writeFileSync("/tmp/sofia.ttf", Buffer.from(SOFIA_TTF_BASE64, "base64"));
const opts = { font: { fontFiles: ["/tmp/sofia.ttf"], loadSystemFonts: false }, fitTo: { mode: "width", value: 1000 } };
const layer = (m) => new Resvg(cakeSvg(m, { lines: iceLines("Sorry about line 23"), seed: "og" }), opts).render();
const a = layer("albedo"), h = layer("height");
const cake = Buffer.from(encodePng(shade(a.pixels, reliefFrom(h.pixels, h.width, h.height, 1000 / CAKE_W)), a.width, a.height, (r) => deflateSync(r))).toString("base64");

const baker = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 720"><defs>
<linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdfdff"/><stop offset="1" stop-color="#c9ccd8"/></linearGradient>
<radialGradient id="c" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff8fa9"/><stop offset="1" stop-color="#ff8fa9" stop-opacity="0"/></radialGradient></defs>
<rect width="720" height="720" fill="#f9bccb"/>
<path d="M120 720c0-120 100-170 240-170s240 50 240 170Z" fill="#fffdf8"/><path d="M300 552h120l-60 92Z" fill="#c80f2a"/><circle cx="360" cy="668" r="9" fill="#17171c"/>
<rect x="318" y="486" width="84" height="80" rx="20" fill="#a4a8b8"/>
<rect x="150" y="318" width="38" height="96" rx="19" fill="#c80f2a"/><rect x="532" y="318" width="38" height="96" rx="19" fill="#c80f2a"/>
<rect x="178" y="214" width="364" height="296" rx="96" fill="url(#m)"/><rect x="214" y="262" width="292" height="208" rx="66" fill="#fff3ea"/>
<circle cx="250" cy="400" r="42" fill="url(#c)"/><circle cx="470" cy="400" r="42" fill="url(#c)"/>
<ellipse cx="298" cy="350" rx="25" ry="31" fill="#17171c"/><ellipse cx="422" cy="350" rx="25" ry="31" fill="#17171c"/><circle cx="306" cy="338" r="9" fill="#fff"/><circle cx="430" cy="338" r="9" fill="#fff"/>
<path d="M264 304q30-26 62-10M456 304q-30-26-62-10" stroke="#17171c" stroke-width="10" fill="none" stroke-linecap="round"/>
<path d="M322 424q38 22 76 0" stroke="#17171c" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M352 384q8 8 16 0" stroke="#d9a58f" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="M226 226c-70-6-86-108-10-124 18-62 92-70 128-32 46-36 122-14 130 40 74 10 66 112-4 116Z" fill="#fff"/><rect x="222" y="196" width="276" height="50" rx="16" fill="#f1edf0"/></svg>`;
const icon = readFileSync("public/icon.svg", "utf8").replace(/(<svg[^>]*>)/, '$1<rect width="64" height="64" fill="#f9bccb"/>');
for (const size of [180, 192, 512]) writeFileSync(`public/icon-${size}.png`, new Resvg(icon, { fitTo: { mode: "width", value: size } }).render().asPng());
writeFileSync("public/baker.png", new Resvg(baker, { fitTo: { mode: "width", value: 720 } }).render().asPng());

const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(process.env.BASE ?? "http://localhost:5173/nope");
await page.waitForTimeout(800);
await page.evaluate(async (png) => {
  document.body.innerHTML = `<div style="position:fixed;inset:0;background:#f9bccb;overflow:hidden"><p class="shout" style="position:absolute;left:56px;top:112px;font-size:118px;text-transform:uppercase">Your AI<br>broke it.<br><span style="color:#c80f2a">Now it<br>says sorry</span></p><img src="data:image/png;base64,${png}" style="position:absolute;right:-120px;top:84px;width:680px;transform:rotate(5deg);filter:drop-shadow(0 30px 26px #6b1e3a70)"></div>`;
  await document.fonts.ready;
  await document.querySelector("img").decode();
}, cake);
await page.waitForTimeout(400);
await page.screenshot({ path: "public/og.png" });
await browser.close();
