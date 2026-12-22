import { DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

export const limits = new RateLimiter(components.rateLimiter, {
  /** Per app: a crash storm shouldn't become a bill. */
  sentryHook: { kind: "token bucket", rate: 120, period: MINUTE, capacity: 240 },
  investigate: { kind: "token bucket", rate: 40, period: HOUR, capacity: 20 },
  /** Per chat. */
  chatMessage: { kind: "token bucket", rate: 20, period: MINUTE, capacity: 20 },
  question: { kind: "token bucket", rate: 30, period: HOUR, capacity: 10 },
  /** Per person. */
  linkCode: { kind: "token bucket", rate: 10, period: HOUR, capacity: 5 },
  createApp: { kind: "fixed window", rate: 20, period: DAY },
  practice: { kind: "token bucket", rate: 10, period: HOUR, capacity: 5 },
  testSetup: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 5 },
  /** The public demo, per visitor and for everyone together. */
  demoBreak: { kind: "token bucket", rate: 4, period: HOUR, capacity: 2 },
  demoBreakAll: { kind: "fixed window", rate: 120, period: DAY },
  /** Forgive or not. Nobody signs in, so a person and a page are both capped. */
  judge: { kind: "token bucket", rate: 40, period: MINUTE, capacity: 40 },
  judgeAll: { kind: "token bucket", rate: 1200, period: MINUTE, capacity: 1200 },
  vote: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 60 },
});
