/**
 * Opens every recording the game quotes, from Entire's real public store, and
 * looks for the words. Needs the network and nothing else.
 */
const { MISTAKES, RECORDINGS, recordingPath } = await import("../shared/mistakes.ts");
const { readRecording } = await import("../convex/lib/recording.ts");
const { findQuote } = await import("../convex/lib/quotes.ts");

const recorded = MISTAKES.filter((m) => m.source.kind === "recording");
const results = await Promise.all(recorded.map(async (m) => {
  const res = await fetch(`https://raw.githubusercontent.com/${RECORDINGS.repo}/${RECORDINGS.commit}/${recordingPath(m.source)}/full.jsonl`);
  const turns = res.ok ? readRecording(await res.text()) : [];
  const missing = m.said.filter((q) => !findQuote(q, turns));
  const at = m.said.map((q) => findQuote(q, turns)?.at?.slice(0, 7));
  const month = new Date(`${m.source.when} 1 UTC`).toISOString().slice(0, 7);
  const ok = res.ok && missing.length === 0 && at.every((a) => a === month);
  console.log(`${ok ? "ok  " : "FAIL"} ${m.id}${ok ? "" : ` ${res.status} ${missing.join(" | ")} said in ${at.join()}, card says ${month}`}`);
  return ok;
}));
console.log(`${results.filter(Boolean).length} of ${recorded.length} recordings say what the cards say`);
process.exit(results.every(Boolean) ? 0 : 1);
