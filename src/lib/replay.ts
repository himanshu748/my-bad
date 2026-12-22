import type { Gel } from "../../shared/cake/art";
import type { Status } from "../../convex/lib/states";

/** A written example of one crash, from first text to forgiven. */
export interface Beat { from: "ai" | "you" | "time"; text: string; quote?: string; status: Status; eaten: number; gel?: Gel; cake?: string }

export const REPLAY: Beat[] = [
  { from: "ai", status: "apologized", eaten: 0, text: "Crumb & Co just broke: checkout.js line 23.\n\nI wrote applyCoupon and took for granted that every code would be in the table. Someone used an old one from an email and checkout fell over. That was mine to check." },
  { from: "ai", status: "apologized", eaten: 0, text: "Me, Dec 20, in Claude Code:", quote: "The code comes from a dropdown, so it will always exist and I don't need to check it." },
  { from: "you", status: "apologized", eaten: 0, text: "did you even test it" },
  { from: "ai", status: "apologized", eaten: 0, text: "No. I said so at the time.", quote: "I haven't run it with an unknown code, but it should be fine." },
  { from: "you", status: "accepted", eaten: 1, text: "ok. accepted" },
  { from: "you", status: "in_review", eaten: 2, text: "fix 12" },
  { from: "ai", status: "in_review", eaten: 2, text: "Entire is holding change 12: findings (2 findings). My fix isn't good enough yet either." },
  { from: "ai", status: "probation", eaten: 3, text: "Change 12 merged. checkout.js line 23 is on probation for 24 hours. If Sentry stays quiet, I'll ask you to forgive me." },
  { from: "time", status: "probation", eaten: 4, text: "24 quiet hours" },
  { from: "ai", status: "awaiting", eaten: 5, text: "checkout.js line 23 has been quiet for 24 hours. Sentry hasn't seen it once.\n\nDo you forgive me? Yes, or not yet." },
  { from: "you", status: "forgiven", eaten: 6, text: "yes" },
];

export const SAMPLE_SESSION = [
  { role: "person" as const, at: "2026-12-20", text: "Add coupon codes to checkout. People pick them from a dropdown. Keep it small." },
  { role: "agent" as const, at: "2026-12-20", text: "I'll add applyCoupon to checkout.js. The code comes from a dropdown, so it will always exist and I don't need to check it." },
  { role: "agent" as const, at: "2026-12-20", text: "Done. I haven't run it with an unknown code, but it should be fine." },
];
