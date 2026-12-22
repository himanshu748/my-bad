/** Uses the screens the way a person would, with sample data and no backend. */
import assert from "node:assert/strict";
import { openBrowser } from "./browser.mjs";

const base = process.env.BASE ?? "http://localhost:5173";
const browser = await openBrowser();
const flows = {
  async "setup: the repository names the app and the first field is the only one needed"(p) {
    await p.goto(`${base}/preview/new`);
    await p.getByLabel("Repository", { exact: true }).fill("https://github.com/you/night-ferry.git");
    assert.equal(await p.getByLabel("What you call it").inputValue(), "Night ferry");
    await p.getByLabel("What you call it").fill("Ferry");
    await p.getByLabel("Repository", { exact: true }).fill("you/other");
    assert.equal(await p.getByLabel("What you call it").inputValue(), "Ferry", "a typed name is kept");
    await p.keyboard.press("Enter");
    await p.getByRole("status").filter({ hasText: "Ferry added" }).waitFor();
  },
  async "setup: steps open by keyboard and removing asks first"(p) {
    await p.goto(`${base}/preview/setup`);
    const card = p.getByRole("article", { name: "Crumb & Co" });
    await card.locator("summary", { hasText: "Hear about crashes" }).focus();
    await p.keyboard.press("Enter");
    await card.getByLabel("Webhook URL", { exact: true }).waitFor();
    await card.getByLabel("Client secret").fill("typed-secret");
    await card.getByRole("button", { name: "Show what I typed" }).last().click();
    assert.equal(await card.getByLabel("Client secret").getAttribute("type"), "text");
    await card.getByRole("button", { name: "Edit" }).click();
    const remove = card.getByRole("button", { name: "Remove this app" });
    await remove.click();
    assert.equal(await p.evaluate(() => document.activeElement?.textContent), "Keep it", "the safe choice has focus");
    await p.keyboard.press("Escape");
    await p.waitForFunction(() => document.activeElement?.textContent === "Remove this app");
  },
  async "setup: a refused password says why and stays open"(p) {
    await p.goto(`${base}/preview/setup`);
    await p.getByRole("button", { name: "Change password" }).click();
    await p.getByLabel("Current password").fill("nope");
    await p.getByLabel("New password").fill("long enough");
    await p.keyboard.press("Enter");
    await p.getByRole("alert").filter({ hasText: "isn't right" }).waitFor();
    assert.equal(await p.getByLabel("New password").inputValue(), "long enough", "nothing typed is lost");
  },
  async "apology: ask, then accept"(p) {
    await p.goto(`${base}/preview/incident`);
    await p.getByRole("button", { name: "Did you even test it?" }).click();
    await p.getByText("I should have run it").waitFor();
    await p.getByRole("button", { name: "Accept" }).click();
    await p.getByText("Apology accepted").waitFor();
    await p.getByText("It isn't over until it's fixed").waitFor();
  },
  async "apology: on a phone the question comes after the words"(p) {
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`${base}/preview/incident`);
    const y = async (l) => (await l.boundingBox()).y;
    assert.ok(await y(p.getByText("I wrote applyCoupon")) < await y(p.getByRole("button", { name: "Accept" })));
    assert.equal(await p.getByRole("button", { name: "Accept" }).count(), 1);
  },
  async "shelf: filter by state and app, then show more"(p) {
    await p.goto(`${base}/preview/shelf`);
    const rows = p.locator("section", { has: p.getByRole("heading", { name: "Everything else" }) }).locator("li");
    await rows.nth(11).waitFor();
    assert.equal(await rows.count(), 12);
    await p.getByRole("button", { name: /^Show \d+ more$/ }).click();
    assert.ok(await rows.count() > 12);
    await p.getByRole("button", { name: "Muted" }).click();
    assert.equal(await rows.count(), 3);
    await p.getByLabel("App", { exact: true }).selectOption("Night Ferry");
    assert.equal(await rows.count(), 1);
  },
  async "game: read, forgive, change your mind, go on to the next"(p) {
    await p.goto(base);
    await p.getByRole("heading", { level: 1, name: "It told people to put glue on pizza" }).waitFor();
    await p.getByRole("button", { name: "Forgive", exact: true }).click();
    await p.getByText("joke that someone posted on Reddit").waitFor();
    assert.equal(await p.evaluate(() => document.activeElement?.textContent), "Next mistake", "the keyboard is at the next step");
    assert.equal(await p.getByRole("link", { name: "Read it at Fortune" }).getAttribute("href"), "https://fortune.com/2024/05/23/googles-ai-search-terrible-advice/");
    await p.getByRole("button", { name: "Change my mind" }).click();
    await p.getByText("Not forgiven").waitFor();
    await p.keyboard.press("Shift+Tab");
    await p.getByRole("button", { name: "Next mistake" }).click();
    await p.getByRole("heading", { level: 1, name: /grieving man/ }).waitFor();
    await p.reload();
    await p.getByRole("heading", { level: 1, name: /grieving man/ }).waitFor();
  },
  async "game: every card can be judged, and the end adds up"(p) {
    await p.goto(base);
    let n = 0;
    for (; n < 40; n++) {
      if (await p.getByRole("heading", { level: 1, name: /judge|soft touch/ }).isVisible()) break;
      await p.getByRole("button", { name: n % 2 ? "Don't forgive" : "Forgive", exact: true }).click();
      await p.getByRole("button", { name: /Next mistake|See how you did/ }).click();
    }
    // Without a backend nothing vouches for a recording, so only the news cards are in.
    await p.getByText(`You forgave ${Math.ceil(n / 2)} of ${n} mistakes.`).waitFor();
    assert.equal(n, 13);
    await p.getByRole("button", { name: "Go round again" }).click();
    await p.getByRole("button", { name: "Forgive", exact: true }).waitFor();
  },
  async "game: the way to check a recording is on the card"(p) {
    await p.goto(`${base}/preview/game/yes?id=two-ais`);
    await p.getByText("How do you know it said that?").click();
    assert.match(await p.getByRole("link", { name: "Open the recording" }).getAttribute("href"), /^https:\/\/github\.com\/entireio\/cli-checkpoints\/tree\/[0-9a-f]{40}\/32\/8e759b573a\/0$/);
  },
  async "makers page: typing ices the cake and saves a picture"(p) {
    await p.goto(`${base}/makers`);
    await p.getByLabel("What did yours break?").fill("Sorry I ate the logs");
    await p.getByRole("img", { name: /Sorry I ate the logs/ }).waitFor();
    const [file] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Save this cake" }).click()]);
    assert.equal(file.suggestedFilename(), "sorry-i-ate-the-logs.png");
  },
};
const results = await Promise.all(Object.entries(flows).map(async ([name, run]) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  try { await run(page); console.log(`ok   ${name}`); return true; } catch (e) { console.log(`FAIL ${name}\n     ${e.message.split("\n").slice(0, 6).join("\n     ")}`); return false; } finally { await ctx.close(); }
}));
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
