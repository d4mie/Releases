import { describe, expect, it } from "vitest";
import { setupCodeMatches } from "./setup-code";

describe("setup code", () => {
  it("accepts only the configured code", () => {
    expect(setupCodeMatches("correct-horse", "correct-horse")).toBe(true);
    expect(setupCodeMatches("wrong-code", "correct-horse")).toBe(false);
  });

  it("refuses setup when no code is configured", () => {
    expect(setupCodeMatches("anything", "")).toBe(false);
    expect(setupCodeMatches("", "correct-horse")).toBe(false);
  });
});
