import type { Turn } from "./evidence";

// Someone else's JSON: every field is checked where it is read.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

/**
 * Reads what the AI said in a session as Entire recorded it (`full.jsonl`).
 * Each agent keeps its own format: Claude Code and Codex are understood here.
 */
export function readRecording(raw: string): Turn[] {
  const turns: Turn[] = [];
  for (const line of raw.split("\n")) {
    // Most lines are tool output. Parsing only the ones that can matter keeps this quick.
    if (!line.includes('"assistant"')) continue;
    let row: Json;
    try { row = JSON.parse(line) as Json; } catch { continue; }
    const content: unknown = row.type === "assistant" ? row.message?.content
      : row.payload?.type === "message" && row.payload.role === "assistant" ? row.payload.content : null;
    if (!Array.isArray(content)) continue;
    for (const part of content as Json[]) {
      if (typeof part?.text === "string" && part.text.trim() !== "") {
        turns.push({ role: "agent", text: part.text, ...(typeof row.timestamp === "string" ? { at: row.timestamp } : {}) });
      }
    }
  }
  return turns;
}
