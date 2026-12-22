import authTest from "@convex-dev/auth/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { type Backend, backend, crashPayload, ENTIRE_SECRET, personTexts, SENTRY_SECRET, sentrySends, settle, world } from "./helpers";

beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] }); process.env.GEMINI_API_KEY = "k"; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const PASSWORD = "correct horse battery staple";
async function person(t: Backend, username: string) {
  const r = await t.mutation(api.auth.signUpWithUsernamePassword, { username, password: PASSWORD });
  if (r.status !== "complete") throw new Error(JSON.stringify(r));
  return t.withIdentity(authTest.sessionIdentity(r.tokens));
}
type Person = Awaited<ReturnType<typeof person>>;
const add = async (p: Person) => {
  const appId = await p.mutation(api.apps.create, { name: "Shop", repo: "acme/shop", sourceRoot: "public" });
  await p.mutation(api.apps.setSecret, { appId, kind: "entire", secret: ENTIRE_SECRET });
  return appId;
};
const texts = (w: ReturnType<typeof world>) => w.sent.filter((s) => s.text).map((s) => s.text!);

describe("setting up", () => {
  it("saves one secret without touching anything else", async () => {
    const t = backend();
    const amara = await person(t, "amara");
    const appId = await amara.mutation(api.apps.create, { name: "Shop", repo: "acme/shop", branch: "release", sourceRoot: "public", probationMinutes: 60 });
    await amara.mutation(api.apps.setSecret, { appId, kind: "sentry", secret: SENTRY_SECRET });
    expect((await amara.query(api.apps.list))[0]).toMatchObject({ branch: "release", sourceRoot: "public", probationMinutes: 60, hasSentrySecret: true, hasEntireSecret: false });
    await expect(amara.mutation(api.apps.setSecret, { appId, kind: "sentry", secret: "  " })).rejects.toThrow("Paste the secret");
    await expect(amara.mutation(api.apps.setSecret, { appId, kind: "entire", secret: "hunter2" })).rejects.toThrow("ent_svc_");
    await expect((await person(t, "bilal")).mutation(api.apps.setSecret, { appId, kind: "sentry", secret: SENTRY_SECRET })).rejects.toThrow(/isn't yours/);
  });

  it("remembers a file it found, and forgets it when the repository changes", async () => {
    const t = backend();
    world();
    const amara = await person(t, "amara");
    const appId = await add(amara);
    const file = "public/demo/checkout.js";
    expect(await amara.action(api.apps.testHistory, { appId, path: `/${file}` })).toMatchObject({ ok: true });
    expect((await amara.query(api.apps.list))[0]!.checked).toMatchObject({ file, agent: "Claude Code" });
    await amara.mutation(api.apps.update, { appId, name: "Shop", repo: "acme/other" });
    expect((await amara.query(api.apps.list))[0]!.checked).toBeUndefined();
  });
});

describe("a practice run", () => {
  it("reads the real session, says it's practice and ends when accepted", async () => {
    const t = backend();
    const w = world();
    const amara = await person(t, "amara");
    const appId = await add(amara);
    const { code } = await amara.mutation(api.chats.createCode, {});
    await personTexts(t, "space_1", `/start ${code}`);
    await settle(t);
    const first = await amara.mutation(api.apps.practice, { appId, path: "public/demo/checkout.js" });
    await settle(t);
    const seen = (await amara.query(api.incidents.get, { incidentId: first }))!;
    expect(seen.incident).toMatchObject({ practice: true, status: "apologized" });
    expect(seen.apologies[0]!.receipts).toHaveLength(1);
    expect(w.prompts.at(-1)).toContain("This is a practice run. Nothing crashed.");
    expect(texts(w).at(-1)).toMatch(/^Practice run for Shop\. Nothing is broken\./);
    expect(texts(w).at(-1)).not.toContain("just broke");

    await expect(amara.mutation(api.incidents.publish, { incidentId: first, on: true })).rejects.toThrow("practice");
    await expect(amara.mutation(api.incidents.answer, { incidentId: first, answer: "fixed" })).rejects.toThrow("isn't possible");
    await personTexts(t, "space_1", "accept");
    await settle(t);
    expect(texts(w).at(-1)).toContain("whole rehearsal");
    expect((await amara.query(api.incidents.get, { incidentId: first }))!.incident.status).toBe("forgiven");

    // A new rehearsal replaces the old one and never the real crashes.
    await amara.mutation(api.apps.setSecret, { appId, kind: "sentry", secret: SENTRY_SECRET });
    const key = (await amara.query(api.apps.list))[0]!.webhookUrl.split("/").at(-1)!;
    await sentrySends(t, key, crashPayload());
    await amara.mutation(api.apps.practice, { appId, path: "public/demo/checkout.js" });
    await settle(t);
    expect((await amara.query(api.incidents.list)).map((i) => i.practice).sort()).toEqual([false, true]);
  });

  it("is honest when there is no session, isn't open to others and is limited", async () => {
    const t = backend();
    world({ noSession: true });
    const amara = await person(t, "amara");
    const appId = await add(amara);
    const id = await amara.mutation(api.apps.practice, { appId, path: "public/demo/checkout.js" });
    await settle(t);
    const seen = (await amara.query(api.incidents.get, { incidentId: id }))!;
    expect(seen.apologies[0]).toMatchObject({ basis: "commit", body: expect.stringContaining("no recorded AI session") });
    await expect((await person(t, "bilal")).mutation(api.apps.practice, { appId, path: "x.ts" })).rejects.toThrow(/isn't yours/);
    await expect((async () => { for (let i = 0; i < 6; i++) await amara.mutation(api.apps.practice, { appId, path: "x.ts" }); })()).rejects.toThrow("enough practice");
  });
});

describe("questions on the site", () => {
  it("answers the owner with a checked quote and nobody else", async () => {
    const t = backend();
    const w = world();
    const amara = await person(t, "amara");
    const incidentId = await amara.mutation(api.apps.practice, { appId: await add(amara), path: "public/demo/checkout.js" });
    await settle(t);
    w.model = { answer: "No. I said so at the time.", quote: "I haven't run it with an unknown code, but it should be fine." };
    expect(await amara.action(api.incidents.ask, { incidentId, question: "did you test it?" })).toMatchObject({ text: "No. I said so at the time.", receipt: { role: "agent" } });
    w.model = { answer: "Yes, I tested it.", quote: "I tested every single case twice" };
    expect((await amara.action(api.incidents.ask, { incidentId, question: "really?" })).receipt).toBeUndefined();
    await expect(amara.action(api.incidents.ask, { incidentId, question: "  " })).rejects.toThrow("Type a question");
    await expect((await person(t, "bilal")).action(api.incidents.ask, { incidentId, question: "hi" })).rejects.toThrow(/isn't yours/);
    await expect(t.action(api.demo.ask, { visitorId: "a".repeat(24), question: "hi" })).rejects.toThrow("Break it first");
    delete process.env.GEMINI_API_KEY;
    await expect(amara.action(api.incidents.ask, { incidentId, question: "hi" })).rejects.toThrow("can't answer");
  });
});

describe("the account", () => {
  it("needs the password to go, then takes everything with it", async () => {
    const t = backend();
    world();
    const amara = await person(t, "amara");
    const appId = await add(amara);
    await amara.mutation(api.apps.practice, { appId, path: "public/demo/checkout.js" });
    await settle(t);
    expect(await amara.query(api.users.me)).toEqual({ username: "amara" });
    expect(await amara.mutation(api.users.deleteAccount, { password: "wrong but long enough" })).toBe("WRONG_PASSWORD");
    expect(await amara.mutation(api.users.deleteAccount, { password: PASSWORD })).toBeNull();
    await settle(t);
    const left = await t.run(async (ctx) => Promise.all((["users", "apps", "incidents", "apologies", "evidence", "events"] as const).map(async (table) => (await ctx.db.query(table).collect()).length)));
    expect(left).toEqual([0, 0, 0, 0, 0, 0]);
    // The name is free again, and the old password opens nothing.
    expect((await t.mutation(api.auth.signInWithUsernamePassword, { username: "amara", password: PASSWORD })).status).toBe("error");
    expect(await (await person(t, "amara")).query(api.apps.list)).toEqual([]);
  });
});
