/**
 * One new person, from signing up to deleting their account, in a real
 * browser on a real backend. Run it only against a throwaway backend: the
 * account and its password are made up here and never leave it.
 *
 *   BASE=http://127.0.0.1:4173 node scripts/journey.mjs
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { openBrowser } from "./browser.mjs";

const base = process.env.BASE ?? "http://127.0.0.1:4173";
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/, "only against a throwaway backend on this machine");
const username = `tester${randomBytes(4).toString("hex")}`;
const password = randomBytes(12).toString("base64url");
const done = (what) => console.log(`ok   ${what}`);

const browser = await openBrowser();
const p = await browser.newPage();
p.setDefaultTimeout(20_000);
const crashes = [];
p.on("pageerror", (e) => crashes.push(e.message));
const signIn = async () => {
  await p.getByLabel("Username").fill(username);
  await p.getByLabel("Password", { exact: true }).fill(password);
};
try {
  await p.goto(`${base}/signin?new`);
  await signIn();
  await p.getByRole("button", { name: "Create account" }).click();
  await p.waitForURL("**/setup");
  done("signed up and landed on setup");

  await p.getByLabel("Repository", { exact: true }).fill("https://github.com/entireio/cli");
  // Pinned to a commit whose session is recorded, so newer work there can't break this.
  await p.locator("summary", { hasText: "Branch, folder and probation" }).click();
  await p.getByLabel("Branch", { exact: true }).fill("7a15f32532e0ec32661fdcf0650c1cc40dec8c20");
  await p.getByRole("button", { name: "Add the app" }).click();
  const card = p.getByRole("article", { name: "Cli" });
  await card.waitFor();
  done("added a public repository");

  const practise = card.getByLabel("Apologise for this file");
  if (!(await practise.isVisible())) await card.locator("summary", { hasText: /practice/i }).click();
  await practise.fill("cmd/entire/cli/remote_topology.go");
  await card.getByRole("button", { name: "Send the practice apology" }).click();
  await p.waitForURL("**/incidents/*");
  await p.getByRole("button", { name: "Accept", exact: true }).click({ timeout: 90_000 });
  await p.getByText("That's the whole thing.").waitFor();
  done("got a practice apology from a real session and accepted it");

  await p.goto(`${base}/setup`);
  await p.getByRole("button", { name: "Sign out" }).click();
  // Setup sends a signed-out person to the sign-in page by itself.
  await p.getByLabel("Username").waitFor();
  await p.goto(`${base}/signin`);
  await signIn();
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL("**/incidents");
  done("signed out and back in");

  await p.goto(`${base}/setup`);
  await p.getByRole("button", { name: "Delete account" }).click();
  await p.getByLabel("Your password, to be sure").fill(password);
  await p.getByRole("button", { name: "Delete everything" }).click();
  await p.waitForURL(`${base}/`);
  await p.goto(`${base}/signin`);
  await signIn();
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.locator("#problem").waitFor();
  done("deleted the account, and it can't sign in any more");
  assert.deepEqual(crashes, [], "the pages threw no errors");
} catch (e) {
  console.log(`FAIL at ${p.url()}\n${(await p.locator("body").innerText()).slice(0, 1500)}`);
  throw e;
} finally {
  await browser.close();
}
