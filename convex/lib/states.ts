/** The life of an apology, as a pure function so every path can be tested. */

export type Status =
  | "investigating" | "apologized" | "accepted" | "in_review"
  | "probation" | "awaiting" | "forgiven" | "muted";

export type Happening =
  | "apology_written" | "accepted" | "rejected" | "fix_linked" | "fix_merged" | "fix_closed"
  | "fixed" | "quiet" | "forgive" | "crashed_again" | "mute";

/** What the caller must do after a change of state. */
export type Effect = "investigate" | "start_probation" | "poll_fix" | "ask_forgiveness" | "relapse";

export interface Step { to: Status; effects: Effect[] }

const step = (to: Status, ...effects: Effect[]): Step => ({ to, effects });

export function advance(from: Status, what: Happening): Step | null {
  if (what === "mute") return from === "muted" ? null : step("muted");
  if (from === "muted") return null;

  switch (what) {
    case "apology_written":
      return from === "investigating" ? step("apologized") : null;
    case "accepted":
      return from === "apologized" ? step("accepted") : null;
    case "rejected":
      if (from === "apologized" || from === "accepted") return step("investigating", "investigate");
      // "Not yet" while it asks to be forgiven buys more probation.
      return from === "awaiting" ? step("probation", "start_probation") : null;
    case "fix_linked":
      return from === "apologized" || from === "accepted" || from === "in_review" ? step("in_review", "poll_fix") : null;
    case "fix_merged":
      return from === "in_review" ? step("probation", "start_probation") : null;
    case "fix_closed":
      return from === "in_review" ? step("accepted") : null;
    case "fixed":
      return from === "apologized" || from === "accepted" || from === "in_review" ? step("probation", "start_probation") : null;
    case "quiet":
      return from === "probation" ? step("awaiting", "ask_forgiveness") : null;
    case "forgive":
      return from === "awaiting" || from === "probation" ? step("forgiven") : null;
    case "crashed_again":
      return from === "probation" || from === "awaiting" || from === "forgiven"
        ? step("investigating", "relapse", "investigate")
        : null;
  }
}

/** Old builds keep crashing for a while after a fix ships. */
export const GRACE_MS = 5 * 60_000;

/** Slices eaten on the cake: it goes as trust comes back. */
export function slicesEaten(i: { status: Status; probationStartedAt?: number; probationEndsAt?: number }, now: number): number {
  switch (i.status) {
    case "accepted": return 1;
    case "in_review": return 2;
    case "probation": {
      const start = i.probationStartedAt ?? now;
      const end = i.probationEndsAt ?? now + 1;
      const done = Math.min(1, Math.max(0, (now - start) / Math.max(1, end - start)));
      return 2 + Math.floor(done * 3);
    }
    case "awaiting": return 5;
    case "forgiven": return 6;
    default: return 0;
  }
}
