import { describe, expect, it } from "vitest";
import type { Doc } from "../convex/_generated/dataModel";
import { refFor } from "../convex/investigate";

const app = { branch: "main" } as Doc<"apps">;

describe("the commit a release names", () => {
  it.each([
    ["SHA-1", "a1".repeat(20)],
    ["SHA-256", "a1".repeat(32)],
  ])("is used for %s repositories", (_, sha) => {
    expect(refFor(app, sha)).toBe(sha);
    expect(refFor(app, `shop@${sha}`)).toBe(sha);
  });

  it("falls back to the branch for anything else", () => {
    expect(refFor(app)).toBe("main");
    expect(refFor(app, "shop@1.4.2")).toBe("main");
    expect(refFor(app, "a".repeat(50))).toBe("main");
  });
});
