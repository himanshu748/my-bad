/** Reads what someone texts back. Plain words, no slash commands needed. */

export type Reply =
  | { kind: "start"; code?: string }
  | { kind: "accept" } | { kind: "reject"; complaint?: string } | { kind: "forgive" }
  | { kind: "why" } | { kind: "show" } | { kind: "list" } | { kind: "help" }
  | { kind: "mute" } | { kind: "unmute" } | { kind: "unlink" }
  | { kind: "fixed"; change?: number }
  | { kind: "pick"; index: number }
  | { kind: "question"; text: string };

const whole = (t: string, ...words: string[]) => words.includes(t);

export function readReply(raw: string): Reply {
  const text = raw.replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
  const start = /^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{1,64}))?$/i.exec(text);
  if (start) return { kind: "start", ...(start[1] ? { code: start[1] } : {}) };

  const t = text.toLowerCase().replace(/^\//, "").replace(/[.!?]+$/, "").trim();

  const change = /^(?:it'?s |that'?s |i |we )?(?:fixed|fix|merged|change|trail|pr)(?: (?:it |this )?(?:in|with|by|is))?(?: (?:change|trail|pr|fix))? ?#?(\d{1,7})$/.exec(t);
  if (change) return { kind: "fixed", change: Number(change[1]) };
  if (/^(?:it'?s |that'?s |i |we |just )?(?:fixed|shipped|deployed|patched|done)(?: (?:it|this|that|now|the fix))?$/.test(t)) return { kind: "fixed" };

  if (whole(t, "accept", "accepted", "apology accepted", "i accept", "ok", "okay", "fine", "it's ok", "it's okay", "its ok", "no worries", "all good", "👍", "❤️")) return { kind: "accept" };
  if (whole(t, "forgive", "forgiven", "i forgive you", "forgive you", "you're forgiven", "youre forgiven", "yes", "yep", "yeah")) return { kind: "forgive" };
  const reject = /^(?:not good enough|not accepted|rejected?|no|nope|not yet|try again|do better|weak|👎)(?:[,.:;!]? +(?:because |since )?(.{3,300}))?$/.exec(t);
  // "No, you lied" is a complaint. "No idea what that means" is a question.
  if (reject && !(/^(?:no|nope) /.test(t) && reject[1])) {
    // Keep the person's own casing for the complaint.
    const complaint = reject[1] ? text.slice(text.length - reject[1].length - (text.length - text.replace(/[.!?]+$/, "").length)).trim() : undefined;
    return { kind: "reject", ...(complaint ? { complaint } : {}) };
  }
  if (whole(t, "why", "how", "explain", "what happened", "why though", "but why")) return { kind: "why" };
  if (whole(t, "show", "show me", "receipts", "open", "link", "page", "details")) return { kind: "show" };
  if (whole(t, "list", "status", "all", "what's open", "whats open")) return { kind: "list" };
  if (whole(t, "help", "start", "hi", "hello", "hey", "menu")) return { kind: "help" };
  if (whole(t, "mute", "shut up", "quiet", "silence")) return { kind: "mute" };
  if (whole(t, "unmute")) return { kind: "unmute" };
  if (whole(t, "stop", "unlink", "unsubscribe", "leave me alone")) return { kind: "unlink" };
  const pick = /^#?(\d)$/.exec(t);
  if (pick) return { kind: "pick", index: Number(pick[1]) };
  return { kind: "question", text: text.slice(0, 500) };
}
