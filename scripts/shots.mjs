/** Screenshots every screen from the dev server: node scripts/shots.mjs [out dir] */
import { mkdirSync } from "node:fs";
import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";

const out = process.argv[2] ?? "shots";
const base = process.env.BASE ?? "http://localhost:5173";
const only = process.argv[3];
mkdirSync(out, { recursive: true });
const browser = await pw.launch({
  executablePath: process.env.CHROME ?? (await chromium.executablePath()),
  args: [...chromium.args.filter((a) => !/gl|gpu|single-process/i.test(a)), "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  headless: true,
});
const pages = [["landing", "/"], ["shelf", "/preview/shelf"], ["empty", "/preview/empty"], ["incident", "/preview/incident"], ["review", "/preview/incident?s=in_review"], ["investigating", "/preview/incident?s=investigating"], ["practice", "/preview/incident?practice"], ["forgiven", "/preview/incident?s=forgiven"], ["new", "/preview/new"], ["setup", "/preview/setup"], ["public", "/preview/public?s=probation"], ["demo", "/preview/demo"], ["missing", "/nope"]];
await Promise.all([["wide", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]].map(async ([size, viewport]) => {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on("console", (m) => m.type() === "error" && console.log(size, "console:", m.text().slice(0, 300)));
  page.on("pageerror", (e) => console.log(size, "error:", e.message.slice(0, 300)));
  for (const [name, path] of pages) {
    if (only && !only.split(",").includes(name)) continue;
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.waitForTimeout(1800);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) console.log(`${size} ${name}: ${wide}px too wide`);
    await page.screenshot({ path: `${out}/${name}-${size}.png`, fullPage: name !== "landing" });
    if (name === "landing") {
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      const stops = size === "wide" ? [0.16, 0.38, 0.6, 0.76, 0.86, 1] : [0.12, 0.35, 0.6, 0.78, 0.88, 1];
      for (const [i, s] of stops.entries()) {
        await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), s * (total - viewport.height));
        await page.waitForTimeout(1100);
        await page.screenshot({ path: `${out}/landing-${size}-${i + 1}.png` });
      }
    }
  }
  await page.close();
}));
await browser.close();
