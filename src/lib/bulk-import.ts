import {
  autoMap,
  findInFileDuplicates,
  missingRequired,
  prepareRows,
  type ColumnMap,
  type ImportField,
  IMPORT_FIELDS,
  type PreparedRow,
  type RowProblem,
  type SheetTable,
} from "@/domain/import-sheet";
import { todayInLagos } from "@/domain/dates";
import type { Officer } from "./auth";
import { nextRef } from "./cases";
import { sql, textCell, withTransaction, type Query } from "./db";
import { loadSettings } from "./settings";
import { readSpreadsheet } from "./spreadsheet";

export type DuplicatePolicy = "reject" | "skip";

export type ImportPreview = {
  headers: string[];
  mapping: ColumnMap;
  missing: string[];
  rowCount: number;
  validCount: number;
  invalid: RowProblem[];
  duplicates: RowProblem[];
  sample: PreparedRow[];
  importableCount: number;
};

function oneProblemPerRow(problems: RowProblem[]): RowProblem[] {
  const seen = new Set<number>();
  const unique: RowProblem[] = [];
  for (const problem of problems) {
    if (seen.has(problem.rowNumber)) continue;
    seen.add(problem.rowNumber);
    unique.push(problem);
  }
  return unique;
}

function parseMap(raw: unknown, headers: string[]): ColumnMap | null {
  if (raw == null || raw === "") return null;
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  if (value == null || typeof value !== "object" || Array.isArray(value)) return null;
  const map: ColumnMap = {};
  for (const field of IMPORT_FIELDS) {
    const index = (value as Record<string, unknown>)[field];
    if (index == null || index === "") continue;
    const number = typeof index === "number" ? index : Number(index);
    if (!Number.isInteger(number) || number < 0 || number >= headers.length) return null;
    map[field as ImportField] = number;
  }
  return map;
}

export function readUpload(bytes: Uint8Array, filename: string): Promise<SheetTable> {
  return readSpreadsheet(bytes, filename);
}

async function existingKeys(query: Query): Promise<{ refs: Set<string>; prints: Set<string> }> {
  const rows = await query(
    `select ref, complainant_name, respondent_name, received_on::text as received_on, summary from cases`,
  );
  const refs = new Set<string>();
  const prints = new Set<string>();
  for (const row of rows) {
    refs.add(textCell(row.ref).toLowerCase());
    prints.add(
      [textCell(row.complainant_name), textCell(row.respondent_name), textCell(row.received_on).slice(0, 10), textCell(row.summary)]
        .join("\n")
        .toLowerCase(),
    );
  }
  return { refs, prints };
}

function dbDuplicates(rows: PreparedRow[], keys: { refs: Set<string>; prints: Set<string> }): RowProblem[] {
  const problems: RowProblem[] = [];
  for (const row of rows) {
    if (row.ref && keys.refs.has(row.ref.toLowerCase())) {
      problems.push({ rowNumber: row.rowNumber, reason: `Reference ${row.ref} is already on the desk.` });
    }
    const print = [row.complainantName, row.respondentName, row.receivedOn, row.summary].join("\n").toLowerCase();
    if (keys.prints.has(print)) {
      problems.push({
        rowNumber: row.rowNumber,
        reason: "A case with the same complainant, respondent, date, and summary is already on the desk.",
      });
    }
  }
  return problems;
}

export async function previewUpload(input: {
  bytes: Uint8Array;
  filename: string;
  mapping?: unknown;
  today?: string;
}): Promise<{ ok: true; preview: ImportPreview } | { ok: false; error: string }> {
  let table: SheetTable;
  try {
    table = await readUpload(input.bytes, input.filename);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "That spreadsheet could not be read." };
  }
  const chosen = parseMap(input.mapping, table.headers);
  if (input.mapping != null && input.mapping !== "" && !chosen) {
    return { ok: false, error: "The column mapping could not be read. Choose the columns again." };
  }
  const mapping = chosen ?? autoMap(table.headers);
  const today = input.today ?? todayInLagos();
  const prepared = prepareRows(table, mapping, today);
  const inFile = findInFileDuplicates(prepared.ready);
  const keys = await existingKeys(sql);
  const againstDesk = dbDuplicates(prepared.ready, keys);
  const duplicates = oneProblemPerRow([...inFile, ...againstDesk]);
  return {
    ok: true,
    preview: {
      headers: table.headers,
      mapping,
      missing: missingRequired(mapping),
      rowCount: table.rows.length,
      validCount: prepared.ready.length,
      invalid: prepared.problems,
      duplicates,
      sample: prepared.ready
        .filter((row) => !duplicates.some((item) => item.rowNumber === row.rowNumber))
        .slice(0, 8),
      importableCount: prepared.ready.filter((row) => !duplicates.some((item) => item.rowNumber === row.rowNumber)).length,
    },
  };
}

async function bumpCounter(query: Query, ref: string): Promise<void> {
  const match = /^CCD-(\d{4})-(\d+)$/.exec(ref);
  if (!match) return;
  const year = Number(match[1]);
  const value = Number(match[2]);
  await query("select pg_advisory_xact_lock(748200, $1)", [year]);
  await query(
    `insert into case_counters (year, last_value) values ($1, $2)
     on conflict (year) do update set last_value = greatest(case_counters.last_value, excluded.last_value)`,
    [year, value],
  );
}

async function insertRows(
  query: Query,
  officer: Officer,
  rows: PreparedRow[],
  mode: "calendar" | "working",
): Promise<number> {
  let imported = 0;
  for (const row of rows) {
    let ref = row.ref;
    if (ref === "") ref = await nextRef(query, row.receivedOn);
    else await bumpCounter(query, ref);
    const closed = row.stage === "out_of_mandate" || row.stage === "closed_resolved" || row.stage === "closed_mediated";
    const inserted = await query(
      `insert into cases (
        ref, complainant_name, complainant_email, complainant_phone, complainant_address,
        respondent_name, respondent_email, respondent_address, summary, sector, stage, received_on,
        deadline_on, deadline_kind, deadline_mode, closed_at
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15, case when $16 then now() else null end)
      returning id`,
      [
        ref,
        row.complainantName,
        row.complainantEmail,
        row.complainantPhone,
        row.complainantAddress,
        row.respondentName,
        row.respondentEmail,
        row.respondentAddress,
        row.summary,
        row.sector,
        row.stage,
        row.receivedOn,
        row.deadlineOn,
        row.deadlineKind,
        row.deadlineOn ? mode : null,
        closed,
      ],
    );
    const id = textCell(inserted[0]?.id);
    const note = row.note || "Imported from a spreadsheet.";
    await query(
      `insert into case_events (case_id, action, from_stage, to_stage, note, channel, occurred_on, actor_email)
       values ($1, 'opened', null, $2, $3, null, $4, $5)`,
      [id, row.stage, note, row.receivedOn, officer.email],
    );
    imported += 1;
  }
  return imported;
}

/** Test seam: insert prepared rows in one transaction, including a deliberately bad row. */
export async function insertImportedRowsForTest(
  officer: Officer,
  rows: PreparedRow[],
): Promise<number> {
  return withTransaction(async (query) => {
    await query("select pg_advisory_xact_lock(748201)");
    return insertRows(query, officer, rows, "calendar");
  });
}

export async function commitUpload(input: {
  officer: Officer;
  bytes: Uint8Array;
  filename: string;
  mapping?: unknown;
  policy: DuplicatePolicy;
  today?: string;
}): Promise<
  | { ok: true; imported: number; skipped: number; skippedRows: RowProblem[] }
  | { ok: false; error: string; invalid?: RowProblem[]; duplicates?: RowProblem[] }
> {
  let table: SheetTable;
  try {
    table = await readUpload(input.bytes, input.filename);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "That spreadsheet could not be read." };
  }
  const chosen = parseMap(input.mapping, table.headers);
  if (input.mapping != null && input.mapping !== "" && !chosen) {
    return { ok: false, error: "The column mapping could not be read. Choose the columns again." };
  }
  const mapping = chosen ?? autoMap(table.headers);
  const today = input.today ?? todayInLagos();
  const prepared = prepareRows(table, mapping, today);
  if (prepared.problems.length > 0 && prepared.problems[0]?.rowNumber === 1 && prepared.ready.length === 0 && table.rows.length > 0 && missingRequired(mapping).length > 0) {
    return { ok: false, error: prepared.problems[0].reason, invalid: prepared.problems };
  }
  if (table.rows.length === 0) return { ok: false, error: "The spreadsheet has headings but no complaint rows." };

  try {
    return await withTransaction(async (query) => {
      await query("select pg_advisory_xact_lock(748201)");
      const inFile = findInFileDuplicates(prepared.ready);
      const keys = await existingKeys(query);
      const againstDesk = dbDuplicates(prepared.ready, keys);
      const duplicates = oneProblemPerRow([...inFile, ...againstDesk]);
      const blocked = new Set([...prepared.problems, ...duplicates].map((item) => item.rowNumber));

      if (input.policy === "reject" && (prepared.problems.length > 0 || duplicates.length > 0)) {
        return {
          ok: false as const,
          error: "Nothing was imported. Fix the rows listed, or choose to skip the bad and duplicate rows.",
          invalid: prepared.problems,
          duplicates,
        };
      }

      const accepted = prepared.ready.filter((row) => !blocked.has(row.rowNumber));
      if (accepted.length === 0) {
        return { ok: false as const, error: "No valid new rows were left to import.", invalid: prepared.problems, duplicates };
      }
      const settings = await loadSettings(query);
      const imported = await insertRows(query, input.officer, accepted, settings.deadlineMode);
      const skippedRows = [...prepared.problems, ...duplicates];
      const skipped = new Set(skippedRows.map((item) => item.rowNumber)).size;
      return { ok: true as const, imported, skipped, skippedRows };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("unique") || message.includes("cases_ref_key")) {
      return { ok: false, error: "A reference in this file was taken while the import was running. Nothing was imported. Try again." };
    }
    return { ok: false, error: "The import failed and nothing was saved. Try again." };
  }
}
