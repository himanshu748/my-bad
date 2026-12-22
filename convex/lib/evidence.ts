import { samePath } from "./paths";
import { redact } from "./redact";

export interface Turn {
  role: "person" | "agent";
  text: string;
  at?: string;
  /** Files this turn wrote to, when the transcript says so. */
  edits?: string[];
}
export interface Evidence { role: "person" | "agent"; text: string; at?: string }

const TURN_CHARS = 1400;
const TOTAL_CHARS = 24_000;

/** Words people and agents use right before something goes wrong. */
const TELLS = /\b(assum\w*|should be (?:fine|safe|ok|enough)|for now|todo|skip\w*|later|always (?:has|exists|set|defined)|never (?:null|empty|happens)|edge case|quick\w*|simpl\w*|not needed|unnecessary|out of scope|no need|trust|happy path|didn'?t (?:run|test)|haven'?t (?:run|tested)|without (?:a )?test)\b/i;

/** Setup text that harnesses inject; nobody said it. */
const INJECTED = /^\s*(?:<[a-z_-]+[ >]|# AGENTS\.md|Caveat: |\[Request interrupted)/i;

export interface EvidenceTarget { file?: string; fn?: string; codeLine?: string; errorValue?: string }

function identifiers(target: EvidenceTarget): string[] {
  const words = `${target.codeLine ?? ""} ${target.errorValue ?? ""}`.match(/[A-Za-z_$][\w$]{3,}/g) ?? [];
  const boring = new Set(["const", "return", "undefined", "null", "function", "await", "async", "cannot", "read", "properties", "reading", "this", "throw", "error", "import", "from", "true", "false", "type", "with", "that", "property", "object"]);
  return [...new Set(words)].filter((w) => !boring.has(w.toLowerCase())).slice(0, 12);
}

/**
 * Picks the part of a session that explains one crash: the turns that edited
 * the file, what was said around them, and the request that started it.
 */
export function pickEvidence(turns: Turn[], target: EvidenceTarget): Evidence[] {
  const clean = turns
    .map((t) => ({ ...t, text: redact(t.text).trim() }))
    .filter((t) => (t.text !== "" || (t.edits?.length ?? 0) > 0) && !INJECTED.test(t.text));
  if (clean.length === 0) return [];

  const base = target.file?.split("/").at(-1);
  const names = identifiers(target);
  const score = clean.map((t) => {
    let s = 0;
    if (target.file && t.edits?.some((e) => samePath(e, target.file!))) s += 8;
    if (base && t.text.includes(base)) s += 3;
    if (target.fn && target.fn.length > 3 && t.text.includes(target.fn)) s += 4;
    s += names.filter((n) => t.text.includes(n)).length * 1.5;
    if (TELLS.test(t.text)) s += 1.5;
    if (t.role === "person") s += 0.5;
    return s;
  });

  // A turn matters more when its neighbours do: that's where the reasons are.
  const total = score.map((s, i) => s + 0.55 * Math.max(score[i - 1] ?? 0, score[i + 1] ?? 0) + 0.25 * Math.max(score[i - 2] ?? 0, score[i + 2] ?? 0));
  const best = total.indexOf(Math.max(...total));
  // The request behind the edit is always kept.
  let ask = best;
  while (ask >= 0 && !(clean[ask]!.role === "person" && clean[ask]!.text !== "")) ask--;

  const order = total.map((s, i) => ({ s: i === ask ? Infinity : s, i })).sort((a, b) => b.s - a.s || a.i - b.i);
  const keep = new Set<number>();
  let used = 0;
  for (const { s, i } of order) {
    const text = clean[i]!.text;
    if (text === "" || (s <= 0 && keep.size >= 6)) continue;
    const size = Math.min(text.length, TURN_CHARS);
    if (used + size > TOTAL_CHARS || keep.size >= 40) break;
    keep.add(i);
    used += size;
  }
  return [...keep].sort((a, b) => a - b).map((i) => {
    const t = clean[i]!;
    return {
      role: t.role,
      text: t.text.length > TURN_CHARS ? `${t.text.slice(0, TURN_CHARS)}…` : t.text,
      ...(t.at ? { at: t.at } : {}),
    };
  });
}
