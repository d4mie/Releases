import { describe, expect, it } from "vitest";
import { excerptSummary, matchFields } from "./pdf-fields";
import { formPdf, letterPdf } from "@/lib/pdf-fixtures";
import { readPdf } from "@/lib/pdf-read";

describe("PDF field matching", () => {
  it("reads a typed complaint form", async () => {
    const read = await readPdf(formPdf(7), "form.pdf");
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const fields = matchFields(read.text);
    expect(fields.ref).toBe("PDF-0007");
    expect(fields.complainantName).toBe("Ada Example 7");
    expect(fields.respondentName).toBe("Example Retail 7 Ltd");
    expect(fields.sector).toBe("E-commerce and retail");
    expect(fields.receivedOn).toBe("2026-12-26");
    expect(fields.details).toMatch(/refund or delivery/);
  });

  it("labels a key excerpt as not an AI summary", () => {
    expect(excerptSummary("The shop kept the money and will not answer.")).toMatch(/will not answer/);
  });

  it("does not invent fields from a free-text letter", async () => {
    const read = await readPdf(letterPdf(2), "letter.pdf");
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const fields = matchFields(read.text);
    expect(fields.ref).toBe("");
  });
});
