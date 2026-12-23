import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { readRecording } from "../convex/lib/recording";
import { iceLines } from "../shared/cake/art";
import { MISTAKES, RECORDINGS, recordingPath, type Recording } from "../shared/mistakes";
import { backend, personTexts, settle, world, type Backend, type World } from "./helpers";

const ANA = "ana0ana0ana0ana0ana0ana0", BEN = "ben0ben0ben0ben0ben0ben0";
const recorded = MISTAKES.filter((m) => m.source.kind === "recording");
const claudeLine = (text: string) => JSON.stringify({ type: "assistant", timestamp: "2026-03-30T10:17:14.603Z", message: { role: "assistant", content: [{ type: "text", text }] } });
/** A stand-in for Entire's public store, in the shape Claude Code sessions have there. */
const tapes = (skip: string[] = []): World["recordings"] => Object.fromEntries(recorded.filter((m) => !skip.includes(m.id)).flatMap((m) => {
  const at = recordingPath(m.source as Recording);
  return [[`${at}/metadata.json`, JSON.stringify({ agent: "Claude Code", model: "example-1[1m]" })], [`${at}/full.jsonl`, ["{broken", JSON.stringify({ type: "user", message: { content: "hello assistant" } }), claudeLine(`Well. ${m.said.join(" And ")} So.`)].join("\n")]];
}));

let t: Backend, w: World;
beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, "error").mockImplementation(() => {}); t = backend(); w = world({ recordings: tapes() }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("the deck", () => {
  it("is well formed", () => {
    expect(new Set(MISTAKES.map((m) => m.id)).size).toBe(MISTAKES.length);
    for (const m of MISTAKES) {
      expect(m.id).toMatch(/^[a-z0-9-]{3,30}$/);
      expect(m.title.length, m.id).toBeLessThanOrEqual(70);
      expect(m.story.length, m.id).toBeLessThanOrEqual(190);
      expect(iceLines(m.icing).length).toBeLessThanOrEqual(3);
      expect(`${m.title}${m.story}${m.after}${m.icing}`, m.id).not.toMatch(/[\u2013\u2014]/);
      if (m.source.kind === "news") expect(m.source.url).toMatch(/^https:\/\//);
      else { expect(m.said.length, `${m.id} needs something to look up`).toBeGreaterThan(0); expect(m.source.checkpoint).toMatch(/^[0-9a-f]{12}$/); }
    }
    expect(RECORDINGS.commit).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe("recordings", () => {
  it("shows a card only after its quotes were found", async () => {
    expect((await t.query(api.game.state, { voterId: ANA })).proofs).toEqual([]);
    expect(await t.mutation(api.game.judge, { voterId: ANA, mistakeId: "two-ais", forgive: true })).toEqual({ ok: false, why: "unknown" });
    const r = await t.action(internal.proof.checkAll, {});
    expect(r).toEqual({ ok: recorded.length, failed: [] });
    const { proofs } = await t.query(api.game.state, { voterId: ANA });
    expect(proofs).toHaveLength(recorded.length);
    expect(proofs.find((p) => p.id === "two-ais")).toMatchObject({ agent: "Claude Code", model: "example-1", said: ["2026-03-30T10:17:14.603Z", "2026-03-30T10:17:14.603Z"] });
    expect(await t.mutation(api.game.judge, { voterId: ANA, mistakeId: "two-ais", forgive: true })).toMatchObject({ ok: true });
  });

  it("leaves out a card whose words aren't in the recording", async () => {
    const at = recordingPath(recorded[0]!.source as Recording);
    w.recordings[`${at}/full.jsonl`] = [claudeLine("Everything went perfectly."), JSON.stringify({ type: "user", message: { content: [{ type: "text", text: recorded[0]!.said.join(" ") }] } })].join("\n");
    const r = await t.action(internal.proof.checkAll, {});
    // A person saying it doesn't make it the AI's words.
    expect(r.failed).toEqual([{ id: recorded[0]!.id, problem: expect.stringContaining("doesn't say") }]);
    expect((await t.query(api.game.state, { voterId: ANA })).proofs.map((p) => p.id)).not.toContain(recorded[0]!.id);
  });

  it("keeps what it proved when the store is down", async () => {
    await t.action(internal.proof.checkAll, {});
    w.recordings = {};
    expect((await t.action(internal.proof.checkAll, {})).ok).toBe(0);
    expect((await t.query(api.game.state, { voterId: ANA })).proofs).toHaveLength(recorded.length);
  });

  it("reads Codex sessions too, and skips what tools printed", () => {
    const raw = [
      JSON.stringify({ timestamp: "2026-05-22T20:28:52Z", type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "I used the wrong folder" }] } }),
      JSON.stringify({ type: "response_item", payload: { type: "function_call_output", output: "assistant said \"assistant\"" } }),
    ].join("\n");
    expect(readRecording(raw)).toEqual([{ role: "agent", text: "I used the wrong folder", at: "2026-05-22T20:28:52Z" }]);
  });
});

describe("votes", () => {
  const judge = (voterId: string, forgive: boolean, mistakeId = "glue-pizza") => t.mutation(api.game.judge, { voterId, mistakeId, forgive });

  it("starts at zero, counts people once and follows a change of mind", async () => {
    expect(await judge(ANA, true)).toEqual({ ok: true, forgave: 1, refused: 0 });
    expect(await judge(ANA, true)).toEqual({ ok: true, forgave: 1, refused: 0 });
    expect(await judge(BEN, false)).toEqual({ ok: true, forgave: 1, refused: 1 });
    expect(await judge(ANA, false)).toEqual({ ok: true, forgave: 0, refused: 2 });
    const rows = await t.run((ctx) => ctx.db.query("verdicts").collect());
    expect(rows).toHaveLength(2);
  });

  it("doesn't show the count to someone who hasn't answered", async () => {
    await judge(ANA, true);
    expect(await t.query(api.game.tally, { voterId: BEN, mistakeId: "glue-pizza" })).toBeNull();
    expect(await t.query(api.game.tallies, { voterId: BEN })).toEqual({});
    expect(await t.query(api.game.tally, { voterId: ANA, mistakeId: "glue-pizza" })).toEqual({ forgave: 1, refused: 0 });
    expect(await t.query(api.game.tallies, { voterId: ANA })).toEqual({ "glue-pizza": { forgave: 1, refused: 0 } });
  });

  it("takes back one person's votes and nobody else's", async () => {
    await judge(ANA, true);
    await judge(ANA, false, "air-canada");
    await judge(BEN, true);
    expect(await t.mutation(api.game.forget, { voterId: ANA })).toBe(2);
    expect(await t.mutation(api.game.forget, { voterId: ANA })).toBe(0);
    expect((await t.query(api.game.state, { voterId: ANA })).mine).toEqual([]);
    expect(await t.query(api.game.tallies, { voterId: BEN })).toEqual({ "glue-pizza": { forgave: 1, refused: 0 } });
    expect(await judge(ANA, false, "air-canada")).toEqual({ ok: true, forgave: 0, refused: 1 });
  });

  it("refuses made-up cards and ids, and slows down a hurry", async () => {
    expect(await judge(ANA, true, "no-such-card")).toEqual({ ok: false, why: "unknown" });
    expect(await judge("short", true)).toEqual({ ok: false, why: "unknown" });
    let slow = 0;
    for (let i = 0; i < 60; i++) if (!(await judge(ANA, i % 2 === 0)).ok) slow++;
    expect(slow).toBeGreaterThan(0);
  });

  it("gives a link preview its own title and picture", async () => {
    const res = await t.fetch("/s/air-canada");
    const html = await res.text();
    expect(html).toContain("Would you forgive it?");
    expect(html).toContain("https://mybad.test/cards/air-canada.jpg");
    expect(html).toContain("url=https://mybad.test/m/air-canada");
    expect((await t.fetch("/s/nope")).status).toBe(302);
  });
});

describe("by text", () => {
  const said = () => w.sent.filter((s) => s.spaceId === "sp").map((s) => s.text ?? "");
  const text = async (what: string) => { const n = said().length; await personTexts(t, "sp", what); await settle(t); return said().slice(n).join("\n---\n"); };

  it("plays from hello, with no account", async () => {
    expect(await text("hi")).toContain("It told people to put glue on pizza");
    const r = await text("yes");
    expect(r).toContain("Forgiven. You're the first to judge this one.");
    expect(r).toContain("Reddit");
    expect(await text("next")).toContain("grieving man");
    expect(await text("no")).toContain("Not forgiven.");
    const rows = await t.run((ctx) => ctx.db.query("tallies").collect());
    expect(rows.map((x) => [x.mistakeId, x.forgave, x.refused])).toEqual([["glue-pizza", 1, 0], ["air-canada", 0, 1]]);
  });

  it("repeats the open question to someone who says hello again", async () => {
    await text(`/start play-${ANA}`);
    for (const hello of ["Hey", "/start", "help"]) expect(await text(hello)).toContain("It told people to put glue on pizza");
    expect(await text("hmm")).toContain("Reply yes if you forgive it");
    expect(await text("yes")).toContain("Forgiven.");
  });

  it("knows the person from the website and doesn't ask twice", async () => {
    await t.mutation(api.game.judge, { voterId: ANA, mistakeId: "glue-pizza", forgive: true });
    const r = await text(`/start play-${ANA}`);
    expect(r).toContain("one real AI mistake a day");
    expect(r).toContain("grieving man");
    await text("👍");
    expect((await t.query(api.game.state, { voterId: ANA })).mine).toContainEqual({ id: "air-canada", forgive: true });
  });

  it("sends one a day, stops when told and gives up when ignored", async () => {
    await text(`/start play-${ANA}`);
    const tomorrow = async () => { const n = said().length; vi.setSystemTime(Date.now() + 86_400_000 + 1000); await t.mutation(internal.daily.send, {}); await settle(t); return said().slice(n); };
    expect(await tomorrow()).toHaveLength(1);
    expect(await tomorrow()).toHaveLength(1);
    expect((await tomorrow())[0]).toContain("leave you in peace");
    expect(await tomorrow()).toHaveLength(0);
    expect(await text("daily")).toContain("One real AI mistake a day");
    expect(await text("stop")).toContain("Stopped");
    expect(await tomorrow()).toHaveLength(0);
  });

  it("says so when there are none left", async () => {
    await t.run(async (ctx) => { for (const m of MISTAKES) await ctx.db.insert("verdicts", { mistakeId: m.id, voterId: ANA, forgive: true }); });
    expect(await text(`/start play-${ANA}`)).toContain("You've judged every mistake");
  });
});
