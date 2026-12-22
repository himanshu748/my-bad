/** Checks every screen on both sizes: axe rules, sideways scroll and tap sizes. */
import { readFileSync } from "node:fs";
import { openBrowser } from "./browser.mjs";

const base = process.env.BASE ?? "http://localhost:5173";
const axe = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const every = ["/", "/all", "/m/air-canada", "/preview/game/yes", "/preview/game/no", "/preview/game/end", "/preview/game/all", "/makers", "/nope", "/preview/shelf", "/preview/empty", "/preview/new", "/preview/setup", "/preview/public?s=probation", "/preview/demo", ...["investigating", "apologized", "in_review", "probation", "awaiting", "forgiven", "muted"].map((s) => `/preview/incident?s=${s}`), "/preview/incident?practice"];
const [part, parts] = (process.env.PART ?? "0/1").split("/").map(Number);
const pages = every.filter((_, i) => i % parts === part);
const browser = await openBrowser();
let bad = 0;
await Promise.all([{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }].map(async (viewport) => {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => { bad++; console.log(`${viewport.width} error ${e.message.slice(0, 200)}`); });
  for (const path of pages) {
    await page.goto(base + path, { waitUntil: "networkidle" });
    // Open everything, so what's folded away is checked too.
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    await page.waitForTimeout(250);
    await page.evaluate(axe);
    const found = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] });
      const small = [...document.querySelectorAll("button, a.btn, input:not([type=hidden]), select, summary")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 1 && !e.classList.contains("sr-only") && (b.height < 40 || b.width < 40); }).map((e) => `small target: ${e.textContent?.slice(0, 40) || e.id}`);
      return [...r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" | ")}`.slice(0, 420)), ...small, ...(document.documentElement.scrollWidth > innerWidth ? [`scrolls sideways by ${document.documentElement.scrollWidth - innerWidth}px`] : [])];
    });
    bad += found.length;
    for (const f of found) console.log(`${viewport.width} ${path}  ${f}`);
  }
  await ctx.close();
}));
await browser.close();
console.log(bad === 0 ? `ok: ${pages.length} screens at 3 sizes` : `${bad} problems`);
process.exit(bad === 0 ? 0 : 1);
