import { SECTORS } from "./labels";
import { parseFlexibleDate } from "./import-sheet";

export type PdfFields = {
  ref: string;
  complainantName: string;
  complainantEmail: string;
  complainantPhone: string;
  complainantAddress: string;
  respondentName: string;
  respondentEmail: string;
  respondentAddress: string;
  sector: string;
  receivedOn: string;
  details: string;
};

/** Label phrases, longest first within each field. Tune this list when a real portal PDF arrives. */
export const FIELD_LABELS: Record<keyof PdfFields, string[]> = {
  ref: ["portal reference", "complaint reference", "reference number", "complaint number", "case number", "reference"],
  complainantName: ["name of complainant", "complainant name", "complainant's name", "full name", "complainant"],
  complainantEmail: ["complainant email", "complainant's email", "email address", "email"],
  complainantPhone: ["complainant phone", "complainant's phone", "phone number", "mobile number", "telephone", "phone"],
  complainantAddress: ["complainant address", "complainant's address", "residential address", "address"],
  respondentName: ["name of respondent", "respondent name", "company name", "business name", "name of company", "respondent", "company", "business"],
  respondentEmail: ["respondent email", "company email", "business email"],
  respondentAddress: ["respondent address", "company address", "business address"],
  sector: ["sector", "category", "industry"],
  receivedOn: ["date received", "date of complaint", "complaint date", "received on", "date"],
  details: ["complaint details", "details of complaint", "nature of complaint", "description of complaint", "complaint", "details"],
};

const FIELD_ORDER = Object.keys(FIELD_LABELS) as (keyof PdfFields)[];

function cleanLabel(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function sectorOf(raw: string): string {
  const key = raw.trim().toLowerCase();
  return SECTORS.find((sector) => sector.toLowerCase() === key) ?? raw.trim();
}

export function emptyFields(): PdfFields {
  return {
    ref: "",
    complainantName: "",
    complainantEmail: "",
    complainantPhone: "",
    complainantAddress: "",
    respondentName: "",
    respondentEmail: "",
    respondentAddress: "",
    sector: "",
    receivedOn: "",
    details: "",
  };
}

function matchLabel(line: string): { field: keyof PdfFields; rest: string } | null {
  const cleaned = cleanLabel(line);
  let best: { field: keyof PdfFields; label: string } | null = null;
  for (const field of FIELD_ORDER) {
    for (const label of FIELD_LABELS[field]) {
      if (cleaned === label || cleaned.startsWith(`${label} `)) {
        if (!best || label.length > best.label.length) best = { field, label };
      }
    }
  }
  if (!best) return null;
  const colon = line.indexOf(":");
  const rest = colon >= 0 ? line.slice(colon + 1).trim() : line.slice(best.label.length).trim();
  return { field: best.field, rest };
}

export function matchFields(text: string): PdfFields {
  const fields = emptyFields();
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "");
  let pending: keyof PdfFields | null = null;
  const details: string[] = [];
  let inDetails = false;

  for (const line of lines) {
    const matched = matchLabel(line);
    if (matched) {
      inDetails = matched.field === "details";
      if (matched.rest !== "") {
        assign(fields, matched.field, matched.rest, details);
        pending = null;
      } else {
        pending = matched.field;
      }
      continue;
    }
    if (pending) {
      assign(fields, pending, line, details);
      pending = null;
      continue;
    }
    if (inDetails) details.push(line);
  }
  if (details.length > 0) fields.details = details.join("\n").slice(0, 8000);
  if (fields.receivedOn) fields.receivedOn = parseFlexibleDate(fields.receivedOn) ?? fields.receivedOn;
  if (fields.sector) fields.sector = sectorOf(fields.sector);
  return fields;
}

function assign(fields: PdfFields, field: keyof PdfFields, value: string, details: string[]): void {
  if (field === "details") {
    details.push(value);
    return;
  }
  if (fields[field] === "") fields[field] = value.slice(0, 400);
}

export function excerptSummary(details: string): string {
  const text = details.replace(/\s+/g, " ").trim();
  if (text === "") return "";
  if (text.length <= 320) return text;
  const cut = text.slice(0, 320);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(" "));
  return `${(stop > 80 ? cut.slice(0, stop) : cut).trim()}…`;
}

export function missingFieldNotes(fields: PdfFields): string[] {
  const notes: string[] = [];
  if (fields.complainantName.trim().length < 2) notes.push("Complainant name was not found.");
  if (fields.respondentName.trim().length < 2) notes.push("Respondent was not found.");
  if (fields.details.trim().length < 10) notes.push("Complaint details were not found.");
  if (fields.sector.trim() === "") notes.push("Sector was not found.");
  if (!parseFlexibleDate(fields.receivedOn)) notes.push("Date received was not found.");
  return notes;
}
