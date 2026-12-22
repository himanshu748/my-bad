/** Loads the built front page like a mid-range phone on 4G. Run `npx vite preview --port 4173` first. */
import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
const browser = await pw.launch({ executablePath: process.env.CHROME ?? (await chromium.executablePath()), args: chromium.args, headless: true });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6e6 / 8), uploadThroughput: (0.75e6 / 8) });
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
let bytes = 0;
cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; });
await page.addInitScript(() => {
  window.seen = { lcp: 0, cls: 0, blocked: 0 };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.seen.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.seen.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.seen.blocked += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true });
});
await page.goto(process.env.BASE ?? "http://localhost:4173", { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
const s = await page.evaluate(() => ({ ...window.seen, fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime }));
console.log(`first paint ${Math.round(s.fcp)} ms, largest paint ${Math.round(s.lcp)} ms, layout shift ${s.cls.toFixed(3)}, blocked ${Math.round(s.blocked)} ms, ${Math.round(bytes / 1024)} kB`);
await browser.close();
