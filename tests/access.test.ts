import authTest from "@convex-dev/auth/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { type Backend, backend, crashPayload, ENTIRE_SECRET, personTexts, SENTRY_SECRET, sentrySends, settle, world } from "./helpers";

beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] }); process.env.GEMINI_API_KEY = "k"; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); for (const k of ["DEMO_REPO", "DEMO_SENTRY_CLIENT_SECRET", "DEMO_ENTIRE_SECRET"]) delete process.env[k]; });

/** Signs up for real, so these tests cover the whole sign-in path. */
async function person(t: Backend, username: string) {
  const r = await t.mutation(api.auth.signUpWithUsernamePassword, { username, password: "correct horse battery staple" });
  if (r.status !== "complete") throw new Error(JSON.stringify(r));
  return t.withIdentity(authTest.sessionIdentity(r.tokens));
}
type Person = Awaited<ReturnType<typeof person>>;
const makeApp = (p: Person, over = {}) => p.mutation(api.apps.create, { name: "Shop", repo: "https://github.com/acme/shop", sourceRoot: "public", probationMinutes: 60, sentrySecret: SENTRY_SECRET, entireSecret: ENTIRE_SECRET, ...over });
const hookKey = async (p: Person) => (await p.query(api.apps.list))[0]!.webhookUrl.split("/").at(-1)!;

describe("who can see what", () => {
  it("needs an account, and rejects a wrong password", async () => {
    const t = backend();
    await expect(t.query(api.apps.list)).rejects.toThrow("Sign in");
    await expect(t.query(api.incidents.list)).rejects.toThrow("Sign in");
    await person(t, "amara");
    expect((await t.mutation(api.auth.signInWithUsernamePassword, { username: "amara", password: "not the password at all" })).status).toBe("error");
  });

  it("keeps one person's apps, crashes and chats away from another", async () => {
    const t = backend();
    world();
    const amara = await person(t, "amara");
    const bilal = await person(t, "bilal");
    const appId = await makeApp(amara);
    await sentrySends(t, await hookKey(amara), crashPayload());
    await settle(t);
    const [mine] = await amara.query(api.incidents.list);
    expect(mine).toMatchObject({ appName: "Shop", icing: "Sorry I trusted the coupon" });

    expect(await bilal.query(api.incidents.list)).toEqual([]);
    expect(await bilal.query(api.incidents.get, { incidentId: mine!.id })).toBeNull();
    const incidentId = mine!.id as Id<"incidents">;
    for (const attempt of [
      () => bilal.mutation(api.incidents.answer, { incidentId, answer: "accept" }),
      () => bilal.mutation(api.incidents.publish, { incidentId, on: true }),
      () => bilal.mutation(api.incidents.remove, { incidentId }),
      () => bilal.mutation(api.apps.remove, { appId }),
      () => bilal.mutation(api.apps.update, { appId, name: "Mine now", repo: "a/b" }),
      () => bilal.action(api.apps.testHistory, { appId, path: "x" }),
      () => bilal.mutation(api.video.make, { incidentId }),
    ]) await expect(attempt()).rejects.toThrow(/isn't yours/);
  });

  it("never sends a stored secret back, sealed or not", async () => {
    const t = backend();
    const amara = await person(t, "amara");
    const appId = await makeApp(amara);
    const shown = JSON.stringify(await amara.query(api.apps.list));
    const row = (await t.run((ctx) => ctx.db.get(appId)))!;
    for (const s of [SENTRY_SECRET, ENTIRE_SECRET, row.sentrySecret!, row.entireSecret!]) expect(shown).not.toContain(s);
    expect(JSON.stringify(row)).not.toContain(SENTRY_SECRET);
    // Saving without retyping a secret keeps it; clearing it removes it.
    await amara.mutation(api.apps.update, { appId, name: "Shop 2", repo: "acme/shop" });
    expect((await amara.query(api.apps.list))[0]).toMatchObject({ name: "Shop 2", hasSentrySecret: true, hasEntireSecret: true });
    await amara.mutation(api.apps.update, { appId, name: "Shop 2", repo: "acme/shop", entireSecret: "" });
    expect((await amara.query(api.apps.list))[0]).toMatchObject({ hasEntireSecret: false });
  });

  it("explains a bad setting instead of saving it", async () => {
    const t = backend();
    const amara = await person(t, "amara");
    await expect(makeApp(amara, { repo: "nope" })).rejects.toThrow("owner/repo");
    await expect(makeApp(amara, { entireSecret: "hello" })).rejects.toThrow("ent_svc_");
    await expect(makeApp(amara, { probationMinutes: 1 })).rejects.toThrow("Probation");
    await expect(makeApp(amara, { branch: "main; rm" })).rejects.toThrow("branch");
  });

  it("removes everything with the app", async () => {
    const t = backend();
    world();
    const amara = await person(t, "amara");
    const appId = await makeApp(amara);
    await sentrySends(t, await hookKey(amara), crashPayload());
    await settle(t);
    await amara.mutation(api.apps.remove, { appId });
    await settle(t);
    const left = await t.run(async (ctx) => Promise.all((["incidents", "apologies", "evidence", "events", "deliveries"] as const).map(async (n) => (await ctx.db.query(n).collect()).length)));
    expect(left).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("linking a chat", () => {
  it("uses each code once and only while it's fresh", async () => {
    const t = backend();
    const w = world();
    const amara = await person(t, "amara");
    const first = await amara.mutation(api.chats.createCode, {});
    const second = await amara.mutation(api.chats.createCode, {});
    await personTexts(t, "s1", `/start ${first.code}`);
    await settle(t);
    expect(w.sent.at(-1)!.text).toContain("expired");
    vi.setSystemTime(Date.now() + 16 * 60_000);
    await personTexts(t, "s1", `/start ${second.code}`);
    await settle(t);
    expect(w.sent.at(-1)!.text).toContain("expired");
    const third = await amara.mutation(api.chats.createCode, {});
    await personTexts(t, "s1", `/start ${third.code}`);
    await settle(t);
    const { chats } = await amara.query(api.chats.list);
    expect(chats).toHaveLength(1);
    await amara.mutation(api.chats.unlink, { chatId: chats[0]!.id });
    expect((await amara.query(api.chats.list)).chats).toHaveLength(0);
  });
});

describe("a published apology", () => {
  it("shows only what was promised, and dies when it's taken down", async () => {
    const t = backend();
    world();
    const amara = await person(t, "amara");
    await makeApp(amara);
    await sentrySends(t, await hookKey(amara), crashPayload());
    await settle(t);
    const incidentId = (await amara.query(api.incidents.list))[0]!.id as Id<"incidents">;
    const slug = (await amara.mutation(api.incidents.publish, { incidentId, on: true }))!.split("/").at(-1)!;
    await settle(t);

    const page = JSON.stringify(await t.query(api.wall.get, { slug }));
    expect(page).toContain("Sorry I trusted the coupon");
    for (const secret of ["sentry.io", "coupons[code].percent / 100", "acme/shop", "a".repeat(40), "production", "Add coupon codes"]) expect(page).not.toContain(secret);

    const share = await t.fetch(`/share/${slug}`);
    const html = await share.text();
    expect(html).toContain(`content="https://mybad.test/cake/${slug}"`);
    const picture = await t.fetch(`/cake/${slug}`);
    expect(picture.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await picture.arrayBuffer()).slice(1, 4)).toEqual(new TextEncoder().encode("PNG"));

    await amara.mutation(api.incidents.publish, { incidentId, on: false });
    expect(await t.query(api.wall.get, { slug })).toBeNull();
    expect((await t.fetch(`/cake/${slug}`)).status).toBe(404);
  });

  it("counts one vote each and lets people change their mind", async () => {
    const t = backend();
    world();
    const amara = await person(t, "amara");
    await makeApp(amara);
    await sentrySends(t, await hookKey(amara), crashPayload());
    await settle(t);
    const incidentId = (await amara.query(api.incidents.list))[0]!.id as Id<"incidents">;
    const slug = (await amara.mutation(api.incidents.publish, { incidentId, on: true }))!.split("/").at(-1)!;
    const v = (voterId: string, forgive: boolean) => t.mutation(api.wall.vote, { slug, voterId, forgive });
    await v("a".repeat(24), true); await v("a".repeat(24), true); await v("b".repeat(24), true); await v("b".repeat(24), false); await v("no good!", true);
    expect(await t.query(api.wall.get, { slug, voterId: "b".repeat(24) })).toMatchObject({ votesYes: 1, votesNo: 1, myVote: false });
    await settle(t);
  });
});

describe("the public demo", () => {
  const V = "v".repeat(24);
  async function demo(t: Backend) {
    process.env.DEMO_REPO = "acme/shop";
    process.env.DEMO_SENTRY_CLIENT_SECRET = SENTRY_SECRET;
    process.env.DEMO_ENTIRE_SECRET = ENTIRE_SECRET;
    return (await t.mutation(internal.demo.setup, {})).split("/").at(-1)!;
  }

  it("gives a visitor their own crash on the page and in their chat, and nobody else's", async () => {
    const t = backend();
    const w = world();
    const key = await demo(t);
    expect(await t.mutation(internal.demo.setup, {})).toContain(key);
    await personTexts(t, "visitor_chat", `/start d-${V}`);
    await t.mutation(api.demo.allow, { visitorId: V });
    await sentrySends(t, key, crashPayload({ tags: [["mybad.visitor", V]] }));
    await settle(t);
    const seen = await t.query(api.demo.watch, { visitorId: V });
    expect(seen).toMatchObject({ linked: true, crash: { incident: { status: "apologized" } } });
    expect((await t.query(api.demo.watch, { visitorId: "w".repeat(24) }))!.crash).toBeUndefined();
    expect(w.sent.some((m) => m.spaceId === "visitor_chat" && m.text?.includes("Crumb & Co just broke"))).toBe(true);
    await t.mutation(api.demo.answer, { visitorId: V, answer: "accept" });
    expect((await t.query(api.demo.watch, { visitorId: V }))!.crash!.incident.status).toBe("accepted");
  });

  it("limits each visitor and won't start when it isn't connected", async () => {
    const t = backend();
    await expect(t.mutation(api.demo.allow, { visitorId: V })).rejects.toThrow("isn't connected");
    await demo(t);
    await t.mutation(api.demo.allow, { visitorId: V });
    await t.mutation(api.demo.allow, { visitorId: V });
    await expect(t.mutation(api.demo.allow, { visitorId: V })).rejects.toThrow("broken it enough");
  });

  it("won't let a visitor tag claim a crash in a private app", async () => {
    const t = backend();
    world();
    const amara = await person(t, "amara");
    await makeApp(amara);
    await sentrySends(t, await hookKey(amara), crashPayload({ tags: [["mybad.visitor", V]] }));
    await settle(t);
    expect((await t.query(api.demo.watch, { visitorId: V }))!.crash).toBeUndefined();
    expect(await amara.query(api.incidents.list)).toHaveLength(1);
  });
});

describe("upkeep", () => {
  it("says which parts are on without saying their values", async () => {
    const t = backend();
    const body = await (await t.fetch("/health")).text();
    expect(JSON.parse(body)).toMatchObject({ ok: true, chat: true, secrets: true });
    expect(body).not.toContain("photon-key");
  });
  it("sweeps old deliveries and codes", async () => {
    const t = backend();
    world();
    const amara = await person(t, "amara");
    await makeApp(amara);
    await sentrySends(t, await hookKey(amara), crashPayload());
    await settle(t);
    await amara.mutation(api.chats.createCode, {});
    vi.setSystemTime(Date.now() + 4 * 86_400_000);
    await t.mutation(internal.maintenance.sweep, {});
    expect(await t.run(async (ctx) => [(await ctx.db.query("deliveries").collect()).length, (await ctx.db.query("linkCodes").collect()).length])).toEqual([0, 0]);
  });
});
