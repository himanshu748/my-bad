/**
 * Two strangers play on a real backend, in real browsers. Run it only against
 * a throwaway backend, because it votes.
 *
 *   BASE=http://127.0.0.1:4173 API=http://127.0.0.1:3211 node scripts/play.mjs
 */
import assert from "node:assert/strict";
import { openBrowser } from "./browser.mjs";

const base = process.env.BASE ?? "http://127.0.0.1:4173";
const api = process.env.API ?? "http://127.0.0.1:3211";
for (const u of [base, api]) assert.match(u, /^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/, "only against a throwaway backend on this machine");
const done = (what) => console.log(`ok   ${what}`);

const browser = await openBrowser();
const crashes = [];
const stranger = async (viewport) => {
  const p = await (await browser.newContext({ viewport })).newPage();
  p.setDefaultTimeout(20_000);
  p.on("pageerror", (e) => crashes.push(e.message));
  return p;
};
const ana = await stranger({ width: 390, height: 844 }), ben = await stranger({ width: 1280, height: 900 });
try {
  await ana.goto(base);
  const forgive = ana.getByRole("button", { name: "Forgive", exact: true });
  await forgive.waitFor();
  const box = await forgive.boundingBox();
  assert.ok(box.y + box.height <= 844, `the buttons are on a phone's first screen, not at ${box.y}`);
  const picture = async (name) => { if (process.env.SHOTS) { await ana.waitForTimeout(1500); await ana.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
  await ana.getByText("1 of 27").waitFor();
  await picture("first-screen");
  await forgive.click();
  await ana.getByText("You're the first to judge this one").waitFor();
  done("a stranger judged the first mistake without signing up");

  await ben.goto(base);
  await ben.getByRole("button", { name: "Don't forgive" }).click();
  await ben.getByText("You're the only one of 2 who didn't forgive it").waitFor();
  await ana.getByText("1 didn't").waitFor();
  await picture("after-the-tap");
  done("the second vote reached the first person's screen by itself");

  await ana.getByRole("button", { name: "Next mistake" }).click();
  await ana.getByRole("heading", { level: 1, name: /another AI was making things up/ }).waitFor();
  await ana.getByRole("button", { name: "Don't forgive" }).click();
  await ana.getByText("How do you know it said that?").click();
  await ana.getByText("Mar 30, 2026").first().waitFor();
  done("a card from a real recording showed up, with when the AI said it");

  await ana.reload();
  await ana.getByText("3 of 27").waitFor();
  done("coming back carries on where they stopped");

  const res = await fetch(`${api}/s/air-canada`);
  assert.match(await res.text(), /Would you forgive it\?/);
  await ben.goto(`${base}/m/air-canada`);
  await ben.getByRole("heading", { level: 1, name: /grieving man/ }).waitFor();
  await ben.goto(`${base}/all`);
  await ben.getByText("You didn't forgive it").waitFor();
  await ben.locator("main li").nth(26).waitFor();
  assert.equal(await ben.locator("main li").count(), 27);
  done("a shared link and the full list work");
  await ben.getByRole("button", { name: "Take back my votes" }).click();
  await ben.getByRole("button", { name: "Take them back" }).click();
  await ben.getByText("Your votes no longer count").waitFor();
  assert.equal(await ben.getByText("You didn't forgive it").count(), 0);
  await ana.goto(`${base}/m/glue-pizza`);
  await ana.getByText("You're the first to judge this one").waitFor();
  done("taking votes back lowers the count for everyone");
  assert.deepEqual(crashes, [], "the pages threw no errors");
} catch (e) {
  for (const p of [ana, ben]) console.log(`FAIL at ${p.url()}\n${(await p.locator("body").innerText()).slice(0, 900)}\n`);
  throw e;
} finally {
  await browser.close();
}
