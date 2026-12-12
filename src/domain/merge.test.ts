import { describe, expect, it } from "vitest";
import { mailtoHref, mergeTemplate } from "./merge";

describe("merge fields", () => {
  it("fills known fields and marks blanks", () => {
    const result = mergeTemplate("Dear {{complainant_name}}, ref {{case_ref}}. Reply: {{respondent_reply}}.", {
      complainant_name: "Amaka Okonkwo",
      case_ref: "CCD-2026-0001",
      respondent_reply: "",
    });
    expect(result.text).toBe("Dear Amaka Okonkwo, ref CCD-2026-0001. Reply: —.");
    expect(result.missing).toEqual(["respondent_reply"]);
  });

  it("builds a mailto link and refuses one that would be too long to open", () => {
    const short = mailtoHref("ada@example.test", "Hello", "A short letter");
    expect(short.href).toMatch(/^mailto:ada%40example\.test\?subject=Hello&body=/);
    const long = mailtoHref("ada@example.test", "Hello", "word ".repeat(800));
    expect(long.href).toBeNull();
    expect(long.reason).toMatch(/too long/);
  });

  it("does not build a mailto link without an email address", () => {
    expect(mailtoHref("", "Hello", "Body").href).toBeNull();
  });
});
