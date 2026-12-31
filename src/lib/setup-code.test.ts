import { afterEach, describe, expect, it } from "vitest";
import { configuredSetupCode, setupCodeMatches } from "./setup-code";

afterEach(() => {
  delete process.env.COMPLAINTS_DESK_SETUP_CODE;
  delete process.env.COMPLAINTS_DESK_SETUP_CODE_NEW;
  delete process.env.DESK_SETUP_CODE;
});

describe("setup code", () => {
  it("accepts only the configured code", () => {
    expect(setupCodeMatches("correct-horse", "correct-horse")).toBe(true);
    expect(setupCodeMatches("wrong-code", "correct-horse")).toBe(false);
  });

  it("ignores the retired setup-code names", () => {
    process.env.COMPLAINTS_DESK_SETUP_CODE = "retired-code";
    process.env.DESK_SETUP_CODE = "other-retired-code";
    process.env.COMPLAINTS_DESK_SETUP_CODE_NEW = "fresh-code";
    expect(configuredSetupCode()).toBe("fresh-code");
    delete process.env.COMPLAINTS_DESK_SETUP_CODE_NEW;
    expect(configuredSetupCode()).toBe("");
  });

  it("refuses setup when no code is configured", () => {
    expect(setupCodeMatches("anything", "")).toBe(false);
    expect(setupCodeMatches("", "correct-horse")).toBe(false);
  });
});
