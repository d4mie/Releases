import { isIsoDate } from "./dates";
import { SECTORS, STAGE_LABEL } from "./labels";
import { isStage, type Stage } from "./workflow";

export const IMPORT_FIELDS = [
  "ref",
  "complainantName",
  "complainantEmail",
  "complainantPhone",
  "complainantAddress",
  "respondentName",
  "respondentEmail",
  "respondentAddress",
  "summary",
  "sector",
  "receivedOn",
  "stage",
  "deadlineOn",
  "note",
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];

export const FIELD_LABEL: Record<ImportField, string> = {
  ref: "Reference",
  complainantName: "Complainant name",
  complainantEmail: "Complainant email",
  complainantPhone: "Complainant phone",
  complainantAddress: "Complainant address",
  respondentName: "Respondent",
  respondentEmail: "Respondent email",
  respondentAddress: "Respondent address",
  summary: "Summary",
  sector: "Sector",
  receivedOn: "Date received",
  stage: "Stage",
  deadlineOn: "Deadline",
  note: "Note",
};

const ALIASES: Record<ImportField, string[]> = {
  ref: ["portalref", "reference", "caseno", "casenumber", "caseref", "complaintref", "ref", "fileno"],
  complainantName: ["complainantname", "complainant", "consumername", "consumer", "customername"],
  complainantEmail: ["complainantemail", "consumeremail", "customeremail", "email"],
  complainantPhone: ["complainantphone", "complainantmobile", "phone", "mobile", "telephone"],
  complainantAddress: ["complainantaddress", "consumeraddress", "address"],
  respondentName: ["respondentname", "respondent", "company", "business", "businessname", "trader"],
  respondentEmail: ["respondentemail", "companyemail", "businessemail"],
  respondentAddress: ["respondentaddress", "companyaddress", "businessaddress", "postaladdress"],
  summary: ["summary", "complaint", "details", "complaintdetails", "description", "narrative"],
  sector: ["sector", "category", "industry"],
  receivedOn: ["datereceived", "receivedon", "received", "date", "complaintdate", "lodged"],
  stage: ["stage", "status", "workflow"],
  deadlineOn: ["deadline", "deadlineon", "due", "duedate", "replydue"],
  note: ["note", "notes", "comment", "comments"],
};

export const MAX_IMPORT_ROWS = 2000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export type ColumnMap = Partial<Record<ImportField, number>>;

export type SheetTable = {
  headers: string[];
  rows: string[][];
};

export type PreparedRow = {
  rowNumber: number;
  ref: string;
  complainantName: string;
  complainantEmail: string;
  complainantPhone: string;
  complainantAddress: string;
  respondentName: string;
  respondentEmail: string;
  respondentAddress: string;
  summary: string;
  sector: string;
  receivedOn: string;
  stage: Stage;
  deadlineOn: string | null;
  deadlineKind: "respondent_reply" | "reminder_reply" | null;
  note: string;
};

export type RowProblem = { rowNumber: number; reason: string };

export function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function autoMap(headers: string[]): ColumnMap {
  const used = new Set<number>();
  const map: ColumnMap = {};
  const normalized = headers.map(normalizeHeader);
  for (const field of IMPORT_FIELDS) {
    const aliases = ALIASES[field];
    let found = -1;
    for (const alias of aliases) {
      found = normalized.findIndex((header, index) => header === alias && !used.has(index));
      if (found >= 0) break;
    }
    if (found >= 0) {
      map[field] = found;
      used.add(found);
    }
  }
  return map;
}

export function parseCsv(text: string): SheetTable {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      cell = "";
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (quoted) throw new Error("The spreadsheet has a quoted value that was never closed.");
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  if (rows.length === 0) throw new Error("The spreadsheet is empty.");
  const headers = rows[0].map((header) => header.trim());
  if (headers.every((header) => header === "")) throw new Error("The spreadsheet has no column headings.");
  return { headers, rows: rows.slice(1) };
}

export function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 80000) return null;
  const utc = Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000;
  const date = new Date(utc);
  const iso = date.toISOString().slice(0, 10);
  return isIsoDate(iso) ? iso : null;
}

export function parseFlexibleDate(raw: string): string | null {
  const value = raw.trim();
  if (value === "") return null;
  if (isIsoDate(value)) return value;
  if (/^\d+(\.\d+)?$/.test(value)) return excelSerialToIso(Number(value));
  const dmy = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(value);
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    return isIsoDate(iso) ? iso : null;
  }
  return null;
}

const STAGE_ALIASES: Record<string, Stage> = {
  new: "received",
  received: "received",
  assess: "received",
  outsidemandate: "out_of_mandate",
  outofmandate: "out_of_mandate",
  redirected: "out_of_mandate",
  acknowledged: "acknowledged",
  acknowledgement: "acknowledged",
  withrespondent: "with_respondent",
  senttorespondent: "with_respondent",
  remindersent: "reminder_sent",
  reminder: "reminder_sent",
  awaitingconfirmation: "pending_confirmation",
  pendingconfirmation: "pending_confirmation",
  awaitingcomplainant: "awaiting_complainant",
  awaitingfinalresponse: "awaiting_respondent_final",
  awaitingrespondentfinal: "awaiting_respondent_final",
  mediation: "mediation",
  withlegal: "with_legal",
  legal: "with_legal",
  closed: "closed_resolved",
  closedresolved: "closed_resolved",
  resolved: "closed_resolved",
  closedmediated: "closed_mediated",
  mediated: "closed_mediated",
};

export function parseStage(raw: string): Stage | null {
  const value = raw.trim();
  if (value === "") return "received";
  if (isStage(value)) return value;
  const key = normalizeHeader(value);
  if (STAGE_ALIASES[key]) return STAGE_ALIASES[key];
  const byLabel = (Object.entries(STAGE_LABEL) as [Stage, string][]).find(
    ([, label]) => normalizeHeader(label) === key,
  );
  return byLabel ? byLabel[0] : null;
}

function cell(row: string[], map: ColumnMap, field: ImportField): string {
  const index = map[field];
  if (index == null) return "";
  return (row[index] ?? "").trim();
}

function sectorOf(raw: string): string | null {
  const key = raw.trim().toLowerCase();
  if (key === "") return null;
  return SECTORS.find((sector) => sector.toLowerCase() === key) ?? null;
}

export function missingRequired(map: ColumnMap): string[] {
  const needed: ImportField[] = ["complainantName", "respondentName", "summary", "sector", "receivedOn"];
  return needed.filter((field) => map[field] == null).map((field) => FIELD_LABEL[field]);
}

export function prepareRows(
  table: SheetTable,
  map: ColumnMap,
  today: string,
): { ready: PreparedRow[]; problems: RowProblem[] } {
  const problems: RowProblem[] = [];
  const ready: PreparedRow[] = [];
  const missing = missingRequired(map);
  if (missing.length > 0) {
    return {
      ready: [],
      problems: [{ rowNumber: 1, reason: `Map these columns before importing: ${missing.join(", ")}.` }],
    };
  }
  if (table.rows.length === 0) {
    return { ready: [], problems: [{ rowNumber: 1, reason: "The spreadsheet has headings but no complaint rows." }] };
  }
  if (table.rows.length > MAX_IMPORT_ROWS) {
    return {
      ready: [],
      problems: [{ rowNumber: 1, reason: `This upload has ${table.rows.length} rows. The limit is ${MAX_IMPORT_ROWS} complaints.` }],
    };
  }

  table.rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const complainantName = cell(row, map, "complainantName");
    const respondentName = cell(row, map, "respondentName");
    const summary = cell(row, map, "summary");
    const sectorRaw = cell(row, map, "sector");
    const receivedRaw = cell(row, map, "receivedOn");
    const email = cell(row, map, "complainantEmail");
    const respondentEmail = cell(row, map, "respondentEmail");
    const ref = cell(row, map, "ref");
    const stage = parseStage(cell(row, map, "stage"));
    const receivedOn = parseFlexibleDate(receivedRaw);
    const deadlineRaw = cell(row, map, "deadlineOn");
    const deadlineOn = deadlineRaw === "" ? null : parseFlexibleDate(deadlineRaw);
    const reasons: string[] = [];
    if (complainantName.length < 2) reasons.push("Complainant name is missing.");
    if (respondentName.length < 2) reasons.push("Respondent is missing.");
    if (summary.length < 10) reasons.push("Summary is missing or too short.");
    const sector = sectorOf(sectorRaw);
    if (!sector) reasons.push(sectorRaw === "" ? "Sector is missing." : `Sector "${sectorRaw}" is not one this desk uses.`);
    if (!receivedOn) reasons.push(receivedRaw === "" ? "Date received is missing." : `Date received "${receivedRaw}" is not a real date. Use day/month/year or year-month-day.`);
    else if (receivedOn > today) reasons.push("Date received is in the future.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) reasons.push("Complainant email does not look right.");
    if (respondentEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(respondentEmail)) reasons.push("Respondent email does not look right.");
    if (!stage) reasons.push(`Stage "${cell(row, map, "stage")}" is not one this desk uses.`);
    if (ref.length > 40) reasons.push("Reference is longer than 40 characters.");
    if (deadlineRaw && !deadlineOn) reasons.push(`Deadline "${deadlineRaw}" is not a real date.`);
    if (stage === "with_respondent" || stage === "reminder_sent") {
      if (!deadlineOn) reasons.push("This stage needs a deadline date, so the 7-day or 5-day clock is not lost.");
    }
    if (reasons.length > 0) {
      problems.push({ rowNumber, reason: reasons.join(" ") });
      return;
    }
    ready.push({
      rowNumber,
      ref,
      complainantName: complainantName.slice(0, 160),
      complainantEmail: email.slice(0, 200),
      complainantPhone: cell(row, map, "complainantPhone").slice(0, 40),
      complainantAddress: cell(row, map, "complainantAddress").slice(0, 400),
      respondentName: respondentName.slice(0, 200),
      respondentEmail: respondentEmail.slice(0, 200),
      respondentAddress: cell(row, map, "respondentAddress").slice(0, 400),
      summary: summary.slice(0, 8000),
      sector: sector!,
      receivedOn: receivedOn!,
      stage: stage!,
      deadlineOn,
      deadlineKind: stage === "with_respondent" ? "respondent_reply" : stage === "reminder_sent" ? "reminder_reply" : null,
      note: cell(row, map, "note").slice(0, 4000),
    });
  });
  return { ready, problems };
}

export function findInFileDuplicates(rows: PreparedRow[]): RowProblem[] {
  const seenRef = new Map<string, number>();
  const seenCase = new Map<string, number>();
  const problems: RowProblem[] = [];
  for (const row of rows) {
    if (row.ref) {
      const key = row.ref.toLowerCase();
      const first = seenRef.get(key);
      if (first) problems.push({ rowNumber: row.rowNumber, reason: `Reference ${row.ref} is repeated. It first appears on row ${first}.` });
      else seenRef.set(key, row.rowNumber);
    }
    const fingerprint = [row.complainantName, row.respondentName, row.receivedOn, row.summary].join("\n").toLowerCase();
    const firstCase = seenCase.get(fingerprint);
    if (firstCase) {
      problems.push({
        rowNumber: row.rowNumber,
        reason: `This looks like the same complaint as row ${firstCase}: same complainant, respondent, date, and summary.`,
      });
    } else seenCase.set(fingerprint, row.rowNumber);
  }
  return problems;
}

export function templateCsv(): string {
  const headers = IMPORT_FIELDS.map((field) => FIELD_LABEL[field]);
  const example = [
    "PORTAL-1001",
    "Ada Example",
    "ada@example.test",
    "08030000000",
    "1 Sample Street, Abuja",
    "Example Retail Ltd",
    "care@example-retail.test",
    "14 Sample Market Road, Enugu",
    "A paid item was not delivered and the shop will not answer.",
    "E-commerce and retail",
    "26/12/2026",
    "received",
    "",
    "Pasted from the portal.",
  ];
  const escape = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  return `${headers.map(escape).join(",")}\n${example.map(escape).join(",")}\n`;
}
