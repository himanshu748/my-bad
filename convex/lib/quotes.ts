import type { Evidence } from "./evidence";

/**
 * A model may word the apology, but it may not invent what was said. Every
 * quote is looked up in the transcript; the ones that aren't there are cut.
 */

const flat = (s: string) =>
  s.replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d\u00ab\u00bb]/g, '"')
    .replace(/[*_`]/g, "").replace(/\u2026/g, "...").replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ").trim().toLowerCase();

export interface Receipt { quote: string; role: "person" | "agent"; at?: string }

export function findQuote(quote: string, evidence: Evidence[]): Receipt | null {
  const trimmed = quote.replace(/^[\s"“”']+|[\s"“”']+$/g, "").replace(/^\.\.\.|\.\.\.$|…$/g, "").trim();
  const q = flat(trimmed);
  // Two or three words prove nothing: "should be fine" is in every session.
  if (q.length < 12 || q.split(" ").length < 3) return null;
  for (const turn of evidence) {
    if (flat(turn.text).includes(q)) return { quote: trimmed, role: turn.role, ...(turn.at ? { at: turn.at } : {}) };
  }
  return null;
}

export function checkReceipts(quotes: unknown[], evidence: Evidence[]): { receipts: Receipt[]; dropped: number } {
  const receipts: Receipt[] = [];
  let dropped = 0;
  for (const q of quotes.slice(0, 6)) {
    const hit = typeof q === "string" && q.length <= 400 ? findQuote(q, evidence) : null;
    if (!hit) dropped++;
    else if (!receipts.some((r) => flat(r.quote) === flat(hit.quote))) receipts.push(hit);
  }
  return { receipts: receipts.slice(0, 3), dropped };
}

/** Removes any sentence that quotes something nobody said. */
export function dropFalseQuotes(prose: string, evidence: Evidence[], alsoTrue: string[] = []): { text: string; dropped: number } {
  const known = [...evidence.map((e) => flat(e.text)), ...alsoTrue.map(flat)];
  let dropped = 0;
  const text = prose
    .split(/(?<=[.!?]["”']?)\s+/)
    .filter((sentence) => {
      const quoted = [...sentence.matchAll(/["“]([^"“”]{3,}?)["”]/g)].map((m) => flat(m[1]!).replace(/[.,!?]+$/, ""));
      const honest = quoted.every((q) => known.some((k) => k.includes(q)));
      if (!honest) dropped++;
      return honest;
    })
    .join(" ")
    .trim();
  return { text, dropped };
}
