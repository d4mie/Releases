import { beforeEach, describe, expect, it } from "vitest";
import { createOfficer } from "./auth";
import { commitUpload, insertImportedRowsForTest, previewUpload } from "./bulk-import";
import { dashboard, listCases } from "./cases";
import { resetDatabaseForTests, sql } from "./db";
import { exportCsv } from "./reports";
import { readSpreadsheet } from "./spreadsheet";
import { POST as commitRoute } from "@/app/api/cases/import/route";
import { POST as previewRoute } from "@/app/api/cases/import/preview/route";
import { GET as templateRoute } from "@/app/api/cases/import/template/route";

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

function csv(rows: string[]): Uint8Array {
  return new TextEncoder().encode(rows.join("\n"));
}

function complaint(n: number, ref = `PORTAL-${n}`): string {
  return `${ref},Person ${n},Shop ${n} Ltd,The item never arrived after payment number ${n}.,Other,26/12/2026`;
}

const HEADER = "Reference,Complainant,Company,Details,Category,Date Received";

beforeEach(async () => {
  await resetDatabaseForTests();
});

describe("bulk import", () => {
  it("previews and imports a CSV, then finds the case by search", async () => {
    const who = await officer();
    const bytes = csv([HEADER, complaint(1)]);
    const preview = await previewUpload({ bytes, filename: "cases.csv", today: TODAY });
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.preview.validCount).toBe(1);
    expect(preview.preview.invalid).toEqual([]);
    const committed = await commitUpload({ officer: who, bytes, filename: "cases.csv", policy: "reject", today: TODAY });
    expect(committed).toMatchObject({ ok: true, imported: 1, skipped: 0 });
    const listed = await listCases({ q: "PORTAL-1", stage: "", sector: "", clock: "" }, TODAY);
    expect(listed.total).toBe(1);
    expect(listed.files[0]?.complainantName).toBe("Person 1");
  });

  it("reads a legacy xls workbook", async () => {
    const { readFileSync } = await import("node:fs");
    const bytes = new Uint8Array(readFileSync(new URL("./fixtures/sample.xls", import.meta.url)));
    const table = await readSpreadsheet(bytes, "sample.xls");
    expect(table.headers[0]).toBe("Reference");
    expect(table.rows[0]?.[1]).toBe("Ada Okonkwo");
  });

  it("reads an xlsx workbook", async () => {
    const who = await officer();
    const { templateXlsx, workbookFromRows } = await import("./spreadsheet");
    const bytes = await workbookFromRows([
      ["Reference", "Complainant", "Company", "Details", "Category", "Date Received"],
      ["XLS-1", "Ada Okonkwo", "Shop Ltd", "The item never arrived after payment.", "Other", "26/12/2026"],
    ]);
    void templateXlsx;
    const committed = await commitUpload({ officer: who, bytes, filename: "cases.xlsx", policy: "reject", today: TODAY });
    expect(committed).toMatchObject({ ok: true, imported: 1 });
  });

  it("rejects a wrong file type, a corrupt workbook, and an empty file", async () => {
    await officer();
    const wrong = await previewUpload({ bytes: csv(["hello"]), filename: "notes.txt", today: TODAY });
    expect(wrong).toMatchObject({ ok: false, error: expect.stringMatching(/csv, .xlsx, or .xls/) });
    const corrupt = await previewUpload({ bytes: new Uint8Array([1, 2, 3, 4]), filename: "cases.xlsx", today: TODAY });
    expect(corrupt).toMatchObject({ ok: false, error: expect.stringMatching(/could not be read/) });
    const empty = await previewUpload({ bytes: new Uint8Array(), filename: "cases.csv", today: TODAY });
    expect(empty).toMatchObject({ ok: false, error: "The file is empty." });
  });

  it("refuses a file over the size limit", async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    await expect(readSpreadsheet(big, "cases.csv")).rejects.toThrow(/5 MB/);
  });

  it("rejects the whole file when a reference is already on the desk", async () => {
    const who = await officer();
    const first = csv([HEADER, complaint(1)]);
    await commitUpload({ officer: who, bytes: first, filename: "a.csv", policy: "reject", today: TODAY });
    const second = csv([HEADER, complaint(2), complaint(1)]);
    const committed = await commitUpload({ officer: who, bytes: second, filename: "b.csv", policy: "reject", today: TODAY });
    expect(committed.ok).toBe(false);
    const count = await sql<{ n: string }>("select count(*)::text as n from cases");
    expect(count[0]?.n).toBe("1");
  });

  it("skips duplicates only when that policy is chosen, and says how many", async () => {
    const who = await officer();
    await commitUpload({
      officer: who,
      bytes: csv([HEADER, complaint(1)]),
      filename: "a.csv",
      policy: "reject",
      today: TODAY,
    });
    const committed = await commitUpload({
      officer: who,
      bytes: csv([HEADER, complaint(1), complaint(2)]),
      filename: "b.csv",
      policy: "skip",
      today: TODAY,
    });
    expect(committed.ok).toBe(true);
    if (!committed.ok) return;
    expect(committed.imported).toBe(1);
    expect(committed.skipped).toBeGreaterThan(0);
    const count = await sql<{ n: string }>("select count(*)::text as n from cases");
    expect(count[0]?.n).toBe("2");
  });

  it("rolls back when a later row cannot be stored", async () => {
    const who = await officer();
    const good = {
      rowNumber: 2,
      ref: "ROLL-1",
      complainantName: "Ada Okonkwo",
      complainantEmail: "",
      complainantPhone: "",
      complainantAddress: "",
      respondentName: "Shop Ltd",
      respondentEmail: "",
      respondentAddress: "",
      summary: "The item never arrived after payment.",
      sector: "Other",
      receivedOn: "2026-12-26",
      stage: "received" as const,
      deadlineOn: null,
      deadlineKind: null,
      note: "",
    };
    await expect(
      insertImportedRowsForTest(who, [good, { ...good, rowNumber: 3, ref: "ROLL-2", stage: "not-a-stage" as never }]),
    ).rejects.toThrow();
    const count = await sql<{ n: string }>("select count(*)::text as n from cases");
    expect(count[0]?.n).toBe("0");
  });

  it("lets only one of two concurrent imports of the same reference succeed", async () => {
    const who = await officer();
    const bytes = csv([HEADER, complaint(9)]);
    const [a, b] = await Promise.all([
      commitUpload({ officer: who, bytes, filename: "a.csv", policy: "reject", today: TODAY }),
      commitUpload({ officer: who, bytes, filename: "b.csv", policy: "reject", today: TODAY }),
    ]);
    const wins = [a, b].filter((result) => result.ok).length;
    expect(wins).toBe(1);
    const count = await sql<{ n: string }>("select count(*)::text as n from cases");
    expect(count[0]?.n).toBe("1");
  });

  it("imports 550 rows and keeps pagination, clocks, and CSV export honest", async () => {
    const who = await officer();
    const rows = [HEADER + ",Stage,Deadline"];
    for (let i = 1; i <= 550; i += 1) {
      const stage = i <= 20 ? "with_respondent" : "received";
      const deadline = i <= 20 ? "2026-12-20" : "";
      rows.push(`${complaint(i)},${stage},${deadline}`);
    }
    const bytes = csv(rows);
    const committed = await commitUpload({ officer: who, bytes, filename: "bulk.csv", policy: "reject", today: TODAY });
    expect(committed).toMatchObject({ ok: true, imported: 550 });
    const page1 = await listCases({ q: "", stage: "", sector: "", clock: "" }, TODAY, 1);
    const page2 = await listCases({ q: "", stage: "", sector: "", clock: "" }, TODAY, 2);
    expect(page1.total).toBe(550);
    expect(page1.files).toHaveLength(50);
    expect(page2.files).toHaveLength(50);
    expect(page1.files[0]?.id).not.toBe(page2.files[0]?.id);
    const found = await listCases({ q: "PORTAL-550", stage: "", sector: "", clock: "" }, TODAY);
    expect(found.total).toBe(1);
    const overdue = await listCases({ q: "", stage: "", sector: "", clock: "overdue" }, TODAY);
    expect(overdue.total).toBe(20);
    const board = await dashboard(TODAY);
    expect(board.openCount).toBe(550);
    expect(board.overdueCount).toBe(20);
    const exported = await exportCsv();
    expect(exported.split("\n").length).toBe(551);
  });

  it("refuses preview, commit, and the template when nobody is signed in", async () => {
    const form = new FormData();
    const payload = csv([HEADER, complaint(1)]);
    form.set("file", new File([payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength) as ArrayBuffer], "cases.csv", { type: "text/csv" }));
    const headers = { "sec-fetch-site": "same-origin" };
    const preview = await previewRoute(new Request("http://desk.test/api/cases/import/preview", { method: "POST", headers, body: form }));
    const commit = await commitRoute(new Request("http://desk.test/api/cases/import", { method: "POST", headers, body: form }));
    const template = await templateRoute(new Request("http://desk.test/api/cases/import/template"));
    expect(preview.status).toBe(401);
    expect(commit.status).toBe(401);
    expect(template.status).toBe(401);
  });
});
