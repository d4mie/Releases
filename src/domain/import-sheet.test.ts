import { describe, expect, it } from "vitest";
import {
  autoMap,
  findInFileDuplicates,
  MAX_IMPORT_ROWS,
  parseCsv,
  parseFlexibleDate,
  prepareRows,
  templateCsv,
} from "./import-sheet";

const TODAY = "2026-12-27";

function sheet(lines: string[]) {
  return parseCsv(lines.join("\n"));
}

describe("spreadsheet import parsing", () => {
  it("maps common portal headings", () => {
    const map = autoMap(["Portal Ref", "Complainant Name", "Company", "Details", "Category", "Date Received"]);
    expect(map.ref).toBe(0);
    expect(map.complainantName).toBe(1);
    expect(map.respondentName).toBe(2);
    expect(map.summary).toBe(3);
    expect(map.sector).toBe(4);
    expect(map.receivedOn).toBe(5);
  });

  it("reads day/month/year and Excel serial dates", () => {
    expect(parseFlexibleDate("26/12/2026")).toBe("2026-12-26");
    expect(parseFlexibleDate("2026-12-26")).toBe("2026-12-26");
    expect(parseFlexibleDate("31/02/2026")).toBeNull();
    expect(parseFlexibleDate("46000")).toBe("2025-12-09");
  });

  it("rejects an unclosed quote and an empty file", () => {
    expect(() => parseCsv('Name,Summary\n"Ada,missing end')).toThrow(/never closed/);
    expect(() => parseCsv("")).toThrow(/empty/);
  });

  it("lists a missing required column instead of importing", () => {
    const table = sheet(["Complainant,Company,Details,Category", "Ada Okonkwo,Shop Ltd,The item never arrived after payment.,Other"]);
    const prepared = prepareRows(table, autoMap(table.headers), TODAY);
    expect(prepared.ready).toHaveLength(0);
    expect(prepared.problems[0]?.reason).toMatch(/Map these columns/);
    expect(prepared.problems[0]?.reason).toMatch(/Date received/);
  });

  it("rejects a received date in the future", () => {
    const table = sheet([
      "Complainant,Company,Details,Category,Date Received",
      "Ada Okonkwo,Shop Ltd,The item never arrived after payment.,Other,28/12/2026",
    ]);
    const prepared = prepareRows(table, autoMap(table.headers), TODAY);
    expect(prepared.ready).toHaveLength(0);
    expect(prepared.problems[0]?.reason).toMatch(/future/);
  });

  it("names the row and the reason for a bad date, sector, and short summary", () => {
    const table = sheet([
      "Complainant,Company,Details,Category,Date Received",
      "Ada Okonkwo,Shop Ltd,short,Other,26/12/2026",
      "Bola Ade,Shop Ltd,The item never arrived after payment.,Not a sector,26/12/2026",
      "Chioma Eze,Shop Ltd,The item never arrived after payment.,Other,32/13/2026",
    ]);
    const prepared = prepareRows(table, autoMap(table.headers), TODAY);
    expect(prepared.ready).toHaveLength(0);
    expect(prepared.problems.map((item) => item.rowNumber)).toEqual([2, 3, 4]);
    expect(prepared.problems[0]?.reason).toMatch(/Summary/);
    expect(prepared.problems[1]?.reason).toMatch(/Sector/);
    expect(prepared.problems[2]?.reason).toMatch(/Date received/);
  });

  it("flags a repeated reference inside the file", () => {
    const table = sheet([
      "Reference,Complainant,Company,Details,Category,Date Received",
      "PORTAL-1,Ada Okonkwo,Shop Ltd,The item never arrived after payment.,Other,26/12/2026",
      "PORTAL-1,Bola Ade,Other Shop,A second complaint about a late refund.,Other,25/12/2026",
    ]);
    const prepared = prepareRows(table, autoMap(table.headers), TODAY);
    const dupes = findInFileDuplicates(prepared.ready);
    expect(dupes).toHaveLength(1);
    expect(dupes[0]?.rowNumber).toBe(3);
    expect(dupes[0]?.reason).toMatch(/row 2/);
  });

  it("refuses more than the row limit", () => {
    const rows = ["Complainant,Company,Details,Category,Date Received"];
    for (let i = 0; i < MAX_IMPORT_ROWS + 1; i += 1) {
      rows.push(`Person ${i},Shop Ltd,The item never arrived after payment number ${i}.,Other,26/12/2026`);
    }
    const table = sheet(rows);
    const prepared = prepareRows(table, autoMap(table.headers), TODAY);
    expect(prepared.ready).toHaveLength(0);
    expect(prepared.problems[0]?.reason).toMatch(/limit is 2000/);
  });

  it("ships a template with the expected headings", () => {
    expect(templateCsv()).toMatch(/^Reference,Complainant name/);
  });
});
