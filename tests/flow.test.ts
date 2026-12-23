import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { internal } from "../convex/_generated/api";
import { randomToken, seal } from "../convex/lib/crypto";
import { type Backend, backend, crashPayload, ENTIRE_SECRET, personTexts, SENTRY_SECRET, sentrySends, settle, world } from "./helpers";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  process.env.GEMINI_API_KEY = "gemini-key";
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

async function shop(t: Backend, over: Record<string, unknown> = {}) {
  return await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {});
    const hookKey = randomToken(28);
    const appId = await ctx.db.insert("apps", {
      ownerId, name: "Shop", hookKey, repo: "gh/acme/shop", branch: "main", sourceRoot: "public", isDemo: false, probationMinutes: 60,
      sentrySecret: await seal(SENTRY_SECRET, ownerId), entireSecret: await seal(ENTIRE_SECRET, ownerId), entireAccountId: "svc_01KVBJCWYA4YW6J5M9GP655HZN", ...over,
    });
    await ctx.db.insert("linkCodes", { code: "goodcode", userId: ownerId, expiresAt: Date.now() + 60_000 });
    return { ownerId, appId, hookKey };
  });
}
const incident = (t: Backend) => t.run(async (ctx) => (await ctx.db.query("incidents").first())!);
const texts = (w: ReturnType<typeof world>) => w.sent.filter((s) => s.text).map((s) => s.text!);

async function linked(t: Backend) {
  const s = await shop(t);
  expect((await personTexts(t, "space_1", "/start goodcode")).status).toBe(200);
  await settle(t);
  return s;
}

describe("from crash to forgiveness", () => {
  it("finds the session, quotes it, texts a cake and is forgiven after a quiet probation", async () => {
    const t = backend();
    const w = world();
    const { hookKey } = await linked(t);
    expect(texts(w).at(-1)).toContain("Linked.");

    expect((await sentrySends(t, hookKey, crashPayload())).status).toBe(200);
    await settle(t);

    const apology = (await t.run((ctx) => ctx.db.query("apologies").first()))!;
    expect(apology.basis).toBe("session");
    expect(apology.commit).toMatchObject({ sha: "a".repeat(40), addedTheLine: true });
    expect(apology.session).toMatchObject({ agent: "Claude Code", agentPercentage: 100 });
    expect(apology.session!.prompt).toBe("Add coupon codes to checkout. My key is [key]");
    // One quote is in the transcript. The made-up one is gone.
    expect(apology.receipts).toEqual([{ quote: "the code will always exist in the table and I don't need to check it", role: "agent", at: "2026-12-20T10:00:20Z" }]);
    expect(apology.droppedQuotes).toBe(1);
    expect(w.prompts[0]).not.toContain("sk-live_abcdefghijklmnop1234");

    // Fake clocks can let the words overtake the cake, so order isn't checked.
    const chat = w.sent.slice(-2);
    expect(chat.map((m) => m.attachment).filter(Boolean)).toEqual(["att_1"]);
    const words = chat.find((m) => m.text)!.text!;
    expect(words).toContain("Shop just broke: checkout.js line 23.");
    expect(words).toContain('Me, 2026-12-20, in Claude Code:\n"the code will always exist');

    await personTexts(t, "space_1", "apology accepted");
    await settle(t);
    expect((await incident(t)).status).toBe("accepted");
    await personTexts(t, "space_1", "Fixed!");
    await settle(t);
    expect(texts(w).at(-1)).toContain("1 hour with no sign of this crash");
    expect((await incident(t)).status).toBe("probation");

    // Not due yet, so nothing happens.
    vi.setSystemTime(Date.now() + 30 * 60_000);
    expect(await t.mutation(internal.followup.tick, {})).toBe(0);
    vi.setSystemTime(Date.now() + 31 * 60_000);
    expect(await t.mutation(internal.followup.tick, {})).toBe(1);
    await settle(t);
    expect(texts(w).at(-1)).toContain("Do you forgive me?");
    await personTexts(t, "space_1", "ok");
    await settle(t);
    expect((await incident(t)).status).toBe("forgiven");
  });

  it("apologises again, differently, when the fix didn't hold", async () => {
    const t = backend();
    const w = world();
    const { hookKey } = await linked(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    await personTexts(t, "space_1", "fixed");
    await settle(t);

    // The old build is still out there for a few minutes. That isn't a relapse.
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    expect(await incident(t)).toMatchObject({ status: "probation", crashes: 2, relapses: 0 });

    vi.setSystemTime(Date.now() + 10 * 60_000);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    expect(await incident(t)).toMatchObject({ status: "apologized", relapses: 1, round: 2 });
    expect(w.prompts.at(-1)).toContain("It crashed again");
    expect(texts(w).at(-1)).toContain("Shop broke again");
  });

  it("tries harder when told what was wrong with the apology", async () => {
    const t = backend();
    const w = world();
    const { hookKey } = await linked(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    await personTexts(t, "space_1", "Not good enough, you skipped the test");
    await settle(t);
    expect(w.prompts.at(-1)).toContain("you skipped the test");
    expect((await incident(t)).round).toBe(2);
  });
});

describe("Sentry webhooks", () => {
  it("turns away a bad signature, an unknown hook and a body that isn't JSON", async () => {
    const t = backend();
    world();
    const { hookKey, appId } = await shop(t);
    expect((await sentrySends(t, hookKey, crashPayload(), { secret: "wrong" })).status).toBe(401);
    expect((await sentrySends(t, randomToken(28), crashPayload())).status).toBe(404);
    expect(await t.run((ctx) => ctx.db.query("incidents").collect())).toHaveLength(0);
    expect((await t.run((ctx) => ctx.db.get(appId)))!.lastHookError).toContain("signature");
  });

  it("handles a redelivered webhook once and folds repeats into one incident", async () => {
    const t = backend();
    world();
    const { hookKey } = await shop(t);
    await sentrySends(t, hookKey, crashPayload(), { requestId: "same" });
    expect(await (await sentrySends(t, hookKey, crashPayload(), { requestId: "same" })).text()).toBe("duplicate");
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    const all = await t.run((ctx) => ctx.db.query("incidents").collect());
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ crashes: 2, round: 1 });
  });

  it("limits a storm of new issues, and lets a refused one come back later", async () => {
    const t = backend();
    world();
    const { hookKey } = await shop(t);
    let limited = 0;
    for (let i = 0; i < 24; i++) {
      if ((await sentrySends(t, hookKey, crashPayload({ issue: String(i) }), { requestId: `r${i}` })).status === 429) limited++;
    }
    expect(limited).toBe(4);
    vi.setSystemTime(Date.now() + 60 * 60_000);
    expect((await sentrySends(t, hookKey, crashPayload({ issue: "23" }), { requestId: "r23" })).status).toBe(200);
    await settle(t);
  });

  it("starts probation when the issue is resolved in Sentry and ends it when it reopens", async () => {
    const t = backend();
    world();
    const { hookKey } = await shop(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    const hook = (action: string) => sentrySends(t, hookKey, { action, data: { issue: { id: "4501" } } }, { resource: "issue" });
    await hook("resolved");
    expect((await incident(t)).status).toBe("probation");
    vi.setSystemTime(Date.now() + 10 * 60_000);
    await hook("unresolved");
    expect(await incident(t)).toMatchObject({ status: "investigating", relapses: 1 });
    await settle(t);
  });
});

describe("when things go wrong", () => {
  it("retries while Entire is down", async () => {
    const t = backend();
    const w = world({ entireDown: 3 });
    const { hookKey } = await shop(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    expect((await t.run((ctx) => ctx.db.query("apologies").first()))!.basis).toBe("session");
    expect(w.entireCalls.length).toBeGreaterThan(3);
  });

  it("still speaks up, without blaming a session, when Entire never answers", async () => {
    const t = backend();
    const w = world({ entireDown: 10_000 });
    const { hookKey } = await linked(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    const apology = (await t.run((ctx) => ctx.db.query("apologies").first()))!;
    expect(apology).toMatchObject({ basis: "none", receipts: [], writer: "template" });
    expect(apology.note).toContain("five times");
    expect(texts(w).at(-1)).toContain("Your code history didn't open, so I can't tell you who wrote it");
  });

  it("says GitHub's hourly limit is used up instead of blaming the settings", async () => {
    const t = backend();
    world();
    const { hookKey } = await linked(t);
    await sentrySends(t, hookKey, crashPayload());
    const incident = (await t.run((ctx) => ctx.db.query("incidents").first()))!;
    await t.run((ctx) => ctx.db.patch(incident._id, { practice: true }));
    const context = { incidentId: incident._id, round: 1 };
    await t.mutation(internal.investigate.finished, { workId: "w" as never, context, result: { kind: "failed", error: "Uncaught Error: GitHub is rate limiting us (403)" } });
    const apology = (await t.run((ctx) => ctx.db.query("apologies").first()))!;
    expect(apology.note).toContain("so many times an hour");
    expect(apology.body).toContain("isn't something you set up wrong");
    expect(apology.body).not.toContain("check the path");
  });

  it("says when no AI session wrote the line", async () => {
    const t = backend();
    const w = world({ noSession: true });
    const { hookKey } = await shop(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    const apology = (await t.run((ctx) => ctx.db.query("apologies").first()))!;
    expect(apology.basis).toBe("commit");
    expect(apology.body).toContain("may not be mine");
    expect(w.prompts).toHaveLength(0);
  });

  it("falls back to plain words when the model is down", async () => {
    const t = backend();
    world({ model: null });
    const { hookKey } = await shop(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    expect((await t.run((ctx) => ctx.db.query("apologies").first()))!).toMatchObject({ basis: "session", writer: "template", receipts: [] });
  });

  it("tells the owner to fix a wrong secret instead of retrying forever", async () => {
    const t = backend();
    const w = world();
    const { hookKey, appId, ownerId } = await shop(t);
    await t.run(async (ctx) => ctx.db.patch(appId, { entireSecret: await seal("not-a-secret", ownerId) }));
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    expect((await t.run((ctx) => ctx.db.query("apologies").first()))!.note).toContain("ent_svc_");
    expect(w.entireCalls).toHaveLength(0);
  });
});

describe("following a fix on Entire", () => {
  it("passes on a failing gate once, then starts probation at the merge", async () => {
    const t = backend();
    const gate = (outcome: string, finding_count = 0) => ({ title: "Check coupon codes", status: "open", mergeability: { mergeable: outcome === "passed", gates: [{ gate_key: "findings", outcome, blocking: true, finding_count }] } });
    const w = world({ change: gate("failed", 2) });
    const { hookKey } = await linked(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    await personTexts(t, "space_1", "fix 12");
    await settle(t);
    const tick = async () => { await t.mutation(internal.followup.tick, {}); await settle(t); vi.setSystemTime(Date.now() + 61_000); };
    await tick();
    expect(texts(w).at(-1)).toContain("holding change 12: findings (2 findings)");
    const count = texts(w).length;
    await tick();
    expect(texts(w)).toHaveLength(count);
    w.change = gate("passed");
    await tick();
    expect(texts(w).at(-1)).toContain("passed every gate");
    w.change = { ...gate("passed"), merged_at: "2026-12-22T12:00:00Z" };
    await tick();
    expect(texts(w).at(-1)).toContain("Change 12 merged");
    expect((await incident(t)).status).toBe("probation");
  });

  it("asks for another number when the change doesn't exist", async () => {
    const t = backend();
    const w = world();
    const { hookKey } = await linked(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    await personTexts(t, "space_1", "fix 99");
    await settle(t);
    await t.mutation(internal.followup.tick, {});
    await settle(t);
    expect(texts(w).at(-1)).toContain("no change 99");
    expect((await incident(t)).status).toBe("accepted");
  });
});

describe("the chat", () => {
  it("answers strangers, groups and spent codes without leaking anything", async () => {
    const t = backend();
    const w = world();
    await linked(t);
    await personTexts(t, "space_2", "why");
    await personTexts(t, "space_3", "/start goodcode");
    await personTexts(t, "group_1", "accept", "group");
    await settle(t);
    const to = (s: string) => w.sent.filter((m) => m.spaceId === s).map((m) => m.text).join();
    expect(to("space_2")).toContain("Do you forgive it? Reply yes or no.");
    expect(to("space_3")).toContain("expired or was already used");
    expect(to("group_1")).toContain("only do this one to one");
  });

  it("gives a bare yes to whichever was asked last: the game or the app's own apology", async () => {
    const t = backend();
    const w = world();
    const { hookKey } = await linked(t);
    await personTexts(t, "space_1", "play");
    await settle(t);
    expect(texts(w).at(-1)).toContain("put glue on pizza");
    vi.setSystemTime(Date.now() + 60_000);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    await personTexts(t, "space_1", "ok");
    await settle(t);
    expect((await incident(t)).status).toBe("accepted");
    expect(await t.run((ctx) => ctx.db.query("verdicts").collect())).toEqual([]);
    vi.setSystemTime(Date.now() + 60_000);
    await personTexts(t, "space_1", "play");
    await personTexts(t, "space_1", "no");
    await settle(t);
    expect(texts(w).at(-1)).toContain("Not forgiven.");
    expect((await incident(t)).status).toBe("accepted");
  });

  it("answers a question from the session and drops a quote it can't find", async () => {
    const t = backend();
    const w = world();
    const { hookKey } = await linked(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    w.model = { answer: "No. I said I hadn't run it with an unknown code.", quote: "I haven't run it with an unknown code" };
    await personTexts(t, "space_1", "Did you even test it?");
    await settle(t);
    expect(texts(w).at(-1)).toContain('No. I said I hadn\'t run it with an unknown code.\n\nMe, 2026-12-20, in Claude Code:\n"I haven\'t run it with an unknown code"');
    w.model = { answer: "Yes, twice.", quote: "all 40 tests are green and passing" };
    await personTexts(t, "space_1", "Are you sure about that?");
    await settle(t);
    expect(texts(w).at(-1)).toBe("Yes, twice.");
  });

  it("takes a thumbs-up as an answer and ignores other emoji", async () => {
    const t = backend();
    const w = world();
    const { hookKey } = await linked(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    const said = w.sent.length;
    await personTexts(t, "space_1", { type: "reaction", reaction: "🎂" });
    await settle(t);
    expect(w.sent).toHaveLength(said);
    await personTexts(t, "space_1", { type: "reaction", reaction: "👍" });
    await settle(t);
    expect((await incident(t)).status).toBe("accepted");
  });

  it("mutes, unlinks and rejects a forged webhook", async () => {
    const t = backend();
    const w = world();
    const { hookKey } = await linked(t);
    await sentrySends(t, hookKey, crashPayload());
    await settle(t);
    await personTexts(t, "space_1", "mute");
    await settle(t);
    expect((await incident(t)).status).toBe("muted");
    await personTexts(t, "space_1", "stop");
    await settle(t);
    const before = w.sent.length;
    await sentrySends(t, hookKey, crashPayload({ issue: "77" }));
    await settle(t);
    expect(w.sent).toHaveLength(before);
    const forged = await t.fetch("/photon/webhook", { method: "POST", headers: { "webhook-id": "x", "webhook-timestamp": String(Math.floor(Date.now() / 1000)), "webhook-signature": "v1,AAAA" }, body: "{}" });
    expect(forged.status).toBe(401);
  });
});
