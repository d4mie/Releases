import { beforeEach, describe, expect, it } from "vitest";
import { createOfficer } from "./auth";
import { resetDatabaseForTests, sql } from "./db";
import { encryptedPdf, formPdf, scannedPdf } from "./pdf-fixtures";
import { commitPdfBatch, loadCasePdf, previewPdfBatch } from "./pdf-upload";
import { readPdf } from "./pdf-read";
import { POST as previewRoute } from "@/app/api/cases/pdfs/preview/route";
import { GET as pdfRoute } from "@/app/api/cases/[id]/pdf/route";
import { listCases } from "./cases";
import { exportCsv } from "./reports";

const TODAY = "2026-12-27";

async function officer() {
  const created = await createOfficer({
    email: "ada@example.test",
    name: "Ada Desk",
    password: "sample-password-1",
    firstAccount: true,
  });
  if (!created.ok) throw new Error(created.error);
  return created.officer;
}

beforeEach(async () => {
  await resetDatabaseForTests();
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
});

describe("PDF upload", () => {
  it("extracts a form, labels the excerpt, saves the PDF, and finds the case", async () => {
    const who = await officer();
    const preview = await previewPdfBatch(who, [{ filename: "form.pdf", bytes: formPdf(3) }], TODAY);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.provider).toBeNull();
    expect(preview.items[0]?.summaryLabel).toBe("Key excerpt, not an AI summary");
    expect(preview.items[0]?.fields.ref).toBe("PDF-0003");
    const item = preview.items[0]!;
    const saved = await commitPdfBatch(
      who,
      preview.batchId,
      [{ fileId: item.fileId, include: true, fields: item.fields, summary: item.summary, summarySource: "gemini" }],
      TODAY,
    );
    expect(saved).toMatchObject({ ok: true, created: 1 });
    const listed = await listCases({ q: "PDF-0003", stage: "", sector: "", clock: "" }, TODAY);
    expect(listed.files[0]?.summarySource).toBe("excerpt");
    expect(listed.files[0]?.shortSummary.length).toBeGreaterThan(10);
    const pdf = await loadCasePdf(listed.files[0]!.id);
    expect(pdf?.filename).toBe("form.pdf");
    expect(pdf?.bytes.byteLength).toBeGreaterThan(20);
    const csv = await exportCsv();
    expect(csv).toMatch(/PDF-0003/);
    expect(csv).toMatch(/short_summary/);
  });

  it("flags a repeated reference and refuses to save it", async () => {
    const who = await officer();
    const first = await previewPdfBatch(who, [{ filename: "a.pdf", bytes: formPdf(4) }], TODAY);
    if (!first.ok) throw new Error(first.error);
    const item = first.items[0]!;
    await commitPdfBatch(who, first.batchId, [{ fileId: item.fileId, include: true, fields: item.fields, summary: item.summary, summarySource: "excerpt" }], TODAY);
    const again = await previewPdfBatch(
      who,
      [
        { filename: "b.pdf", bytes: formPdf(4) },
        { filename: "c.pdf", bytes: formPdf(9) },
        { filename: "d.pdf", bytes: formPdf(9) },
      ],
      TODAY,
    );
    if (!again.ok) throw new Error(again.error);
    expect(again.items[0]?.duplicate).toMatch(/already on the desk/);
    expect(again.items[2]?.duplicate).toMatch(/repeated/);
    const saved = await commitPdfBatch(
      who,
      again.batchId,
      again.items.map((row) => ({ fileId: row.fileId, include: true, fields: row.fields, summary: row.summary, summarySource: row.summarySource })),
      TODAY,
    );
    expect(saved.ok).toBe(false);
    if (!saved.ok) expect(saved.error).toMatch(/already on the desk or repeated/);
    const count = await sql<{ n: string }>("select count(*)::text as n from cases");
    expect(count[0]?.n).toBe("1");
  });

  it("keeps going when one file is corrupt, encrypted, empty, or not a PDF", async () => {
    const who = await officer();
    const preview = await previewPdfBatch(
      who,
      [
        { filename: "good.pdf", bytes: formPdf(8) },
        { filename: "bad.pdf", bytes: new TextEncoder().encode("%PDF-1.4\nnot a real pdf") },
        { filename: "locked.pdf", bytes: encryptedPdf() },
        { filename: "empty.pdf", bytes: new Uint8Array() },
        { filename: "notes.txt", bytes: new TextEncoder().encode("hello") },
        { filename: "scan.pdf", bytes: scannedPdf() },
      ],
      TODAY,
    );
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.items[0]?.error).toBeNull();
    expect(preview.items[1]?.error).toMatch(/damaged|could not be read|not a PDF/);
    expect(preview.items[2]?.error).toMatch(/password-protected/);
    expect(preview.items[3]?.error).toMatch(/empty|not a PDF/);
    expect(preview.items[4]?.error).toBe("This file is not a PDF.");
    expect(preview.items[5]?.scanned).toBe(true);
    expect(preview.items[5]?.notes.join(" ")).toMatch(/no text layer/);
  });

  it("refuses too many files and an oversized PDF", async () => {
    const who = await officer();
    const many = Array.from({ length: 61 }, (_, index) => ({ filename: `f${index}.pdf`, bytes: formPdf(index + 1) }));
    const preview = await previewPdfBatch(who, many, TODAY);
    expect(preview).toMatchObject({ ok: false, error: expect.stringMatching(/limit is 60/) });
    const big = new Uint8Array(8 * 1024 * 1024 + 1);
    big.set(new TextEncoder().encode("%PDF-"));
    const read = await readPdf(big, "big.pdf");
    expect(read).toMatchObject({ ok: false, error: expect.stringMatching(/8 MB/) });
  });

  it("rolls back when a later selected PDF cannot be saved", async () => {
    const who = await officer();
    const preview = await previewPdfBatch(
      who,
      [
        { filename: "one.pdf", bytes: formPdf(11) },
        { filename: "two.pdf", bytes: formPdf(12) },
      ],
      TODAY,
    );
    if (!preview.ok) throw new Error(preview.error);
    await sql("delete from pdf_batch_files where id = $1", [preview.items[1]!.fileId]);
    const saved = await commitPdfBatch(
      who,
      preview.batchId,
      preview.items.map((row) => ({
        fileId: row.fileId,
        include: true,
        fields: row.fields,
        summary: row.summary,
        summarySource: row.summarySource,
      })),
      TODAY,
    );
    expect(saved.ok).toBe(false);
    const count = await sql<{ n: string }>("select count(*)::text as n from cases");
    expect(count[0]?.n).toBe("0");
    const pdfs = await sql<{ n: string }>("select count(*)::text as n from case_pdfs");
    expect(pdfs[0]?.n).toBe("0");
  });

  it("lets only one of two concurrent saves of the same reference succeed", async () => {
    const who = await officer();
    const a = await previewPdfBatch(who, [{ filename: "a.pdf", bytes: formPdf(15) }], TODAY);
    const b = await previewPdfBatch(who, [{ filename: "b.pdf", bytes: formPdf(15) }], TODAY);
    if (!a.ok || !b.ok) throw new Error("preview failed");
    const [left, right] = await Promise.all([
      commitPdfBatch(who, a.batchId, [{ fileId: a.items[0]!.fileId, include: true, fields: a.items[0]!.fields, summary: a.items[0]!.summary, summarySource: "excerpt" }], TODAY),
      commitPdfBatch(who, b.batchId, [{ fileId: b.items[0]!.fileId, include: true, fields: b.items[0]!.fields, summary: b.items[0]!.summary, summarySource: "excerpt" }], TODAY),
    ]);
    expect([left, right].filter((result) => result.ok)).toHaveLength(1);
    const count = await sql<{ n: string }>("select count(*)::text as n from cases");
    expect(count[0]?.n).toBe("1");
  });

  it("saves a batch of 52 PDFs", async () => {
    const who = await officer();
    const files = Array.from({ length: 52 }, (_, index) => ({ filename: `batch-${index + 1}.pdf`, bytes: formPdf(index + 1) }));
    const preview = await previewPdfBatch(who, files, TODAY);
    if (!preview.ok) throw new Error(preview.error);
    expect(preview.items).toHaveLength(52);
    expect(preview.items.every((item) => item.error == null && item.fields.ref !== "")).toBe(true);
    const saved = await commitPdfBatch(
      who,
      preview.batchId,
      preview.items.map((item) => ({
        fileId: item.fileId,
        include: true,
        fields: item.fields,
        summary: item.summary,
        summarySource: item.summarySource,
      })),
      TODAY,
    );
    expect(saved).toMatchObject({ ok: true, created: 52 });
  });

  it("refuses preview and PDF download when nobody is signed in", async () => {
    const form = new FormData();
    const pdf = formPdf(1);
    form.append("files", new File([pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer], "form.pdf", { type: "application/pdf" }));
    const preview = await previewRoute(
      new Request("http://desk.test/api/cases/pdfs/preview", { method: "POST", headers: { "sec-fetch-site": "same-origin" }, body: form }),
    );
    const download = await pdfRoute(new Request("http://desk.test/api/cases/1/pdf"), { params: Promise.resolve({ id: "1" }) });
    expect(preview.status).toBe(401);
    expect(download.status).toBe(401);
  });
});
