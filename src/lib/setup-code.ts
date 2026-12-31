import { createHash, timingSafeEqual } from "node:crypto";

export function configuredSetupCode(): string {
  return process.env.COMPLAINTS_DESK_SETUP_CODE_NEW?.trim() ?? "";
}

export function setupCodeMatches(given: string, expected = configuredSetupCode()): boolean {
  if (expected === "" || given === "") return false;
  const left = createHash("sha256").update(given).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}
