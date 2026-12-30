import { randomBytes } from "node:crypto";
import { excerptSummary, matchFields, missingFieldNotes, type PdfFields } from "@/domain/pdf-fields";
import { parseFlexibleDate } from "@/domain/import-sheet";
import { SECTORS } from "@/domain/labels";
import { todayInLagos } from "@/domain/dates";
import type { Officer } from "./auth";
import { nextRef } from "./cases";
import { sql, textCell, withTransaction } from "./db";
import { pdfAiProvider, readComplaintWithAi } from "./pdf-ai";
import { MAX_BATCH_BYTES, MAX_PDF_BYTES, MAX_PDF_FILES, readPdf } from "./pdf-read";

export type PdfReviewItem = {
  fileId: string;
  filename: string;
  error: string | null;
  scanned: boolean;
  fields: PdfFields;
  summary: string;
  summarySource: "excerpt" | "gemini" | "openai" | "none";
  summaryLabel: string;
  notes: string[];
  duplicate: string | null;
};

function bytesOf(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (Buffer.isBuffer(value)) return new Uint8Array(value);
  return new Uint8Array();
}

function labelFor(source: PdfReviewItem["summarySource"]): string {
  if (source === "gemini") return "AI summary from Gemini";
  if (source === "openai") return "AI summary from OpenAI";
  if (source === "excerpt") return "Key excerpt, not an AI summary";
  return "No summary yet";
}

async function existingRefs(): Promise<Set<string>> {
  const rows = await sql<{ ref: string }>("select ref from cases");
  return new Set(rows.map((row) => textCell(row.ref).toLowerCase()));
}

export async function previewPdfBatch(
  officer: Officer,
  files: { filename: string; bytes: Uint8Array }[],
  today = todayInLagos(),
): Promise<{ ok: true; batchId: string; provider: string | null; items: PdfReviewItem[] } | { ok: false; error: string }> {
  if (files.length === 0) return { ok: false, error: "Choose at least one PDF." };
  if (files.length > MAX_PDF_FILES) {
    return { ok: false, error: `This batch has ${files.length} files. The limit is ${MAX_PDF_FILES} PDFs.` };
  }
  const total = files.reduce((sum, file) => sum + file.bytes.byteLength, 0);
  if (total > MAX_BATCH_BYTES) return { ok: false, error: "This batch is larger than 48 MB. Split it into smaller uploads." };

  await sql("delete from pdf_batches where created_at < now() - interval '2 hours'");
  const batchId = randomBytes(16).toString("hex");
  await sql("insert into pdf_batches (id, officer_id) values ($1, $2)", [batchId, officer.id]);

  const deskRefs = await existingRefs();
  const seen = new Map<string, string>();
  const items: PdfReviewItem[] = [];
  const provider = pdfAiProvider();

  for (const file of files) {
    const inserted = await sql<{ id: string }>(
      "insert into pdf_batch_files (batch_id, filename, bytes) values ($1, $2, $3) returning id",
      [batchId, file.filename.slice(0, 180), Buffer.from(file.bytes)],
    );
    const fileId = textCell(inserted[0]?.id);
    const read = await readPdf(file.bytes, file.filename);
    if (!read.ok) {
      items.push({
        fileId,
        filename: file.filename,
        error: read.error,
        scanned: false,
        fields: matchFields(""),
        summary: "",
        summarySource: "none",
        summaryLabel: labelFor("none"),
        notes: [],
        duplicate: null,
      });
      continue;
    }

    let fields = matchFields(read.text);
    let summary = excerptSummary(fields.details || read.text);
    let summarySource: PdfReviewItem["summarySource"] = summary ? "excerpt" : "none";
    const notes = read.scanned ? ["This PDF has no text layer. It looks like a scan."] : [];

    if (provider && (!read.scanned || provider === "gemini")) {
      const ai = await readComplaintWithAi({ text: read.text, pdf: file.bytes, scanned: read.scanned });
      if (ai.ok) {
        fields = { ...fields, ...Object.fromEntries(Object.entries(ai.fields).filter(([, value]) => value !== "")) } as typeof fields;
        summary = ai.summary;
        summarySource = provider;
      } else {
        notes.push(ai.error);
      }
    } else if (read.scanned) {
      notes.push("Fill this one by hand. No key that can read a scan is set.");
    }

    if (fields.receivedOn && !parseFlexibleDate(fields.receivedOn) && fields.receivedOn > today) {
      notes.push("Check the date received.");
    }
    notes.push(...missingFieldNotes(fields));

    let duplicate: string | null = null;
    const refKey = fields.ref.trim().toLowerCase();
    if (refKey && deskRefs.has(refKey)) duplicate = `Reference ${fields.ref} is already on the desk.`;
    else if (refKey && seen.has(refKey)) duplicate = `Reference ${fields.ref} is repeated in this batch. It first appears in ${seen.get(refKey)}.`;
    else if (refKey) seen.set(refKey, file.filename);

    await sql("update pdf_batch_files set summary_source = $2 where id = $1", [fileId, summarySource]);
    items.push({
      fileId,
      filename: file.filename,
      error: null,
      scanned: read.scanned,
      fields,
      summary,
      summarySource,
      summaryLabel: labelFor(summarySource),
      notes,
      duplicate,
    });
  }

  return { ok: true, batchId, provider, items };
}

export type PdfCommitItem = {
  fileId: string;
  include: boolean;
  fields: PdfFields;
  summary: string;
  summarySource: PdfReviewItem["summarySource"];
};

function validFields(fields: PdfFields, today: string): string | null {
  if (fields.complainantName.trim().length < 2) return "Enter the complainant's name.";
  if (fields.respondentName.trim().length < 2) return "Enter the respondent.";
  if (fields.details.trim().length < 10) return "Enter the complaint details.";
  if (!(SECTORS as readonly string[]).includes(fields.sector.trim())) return "Choose a sector from the list.";
  const received = parseFlexibleDate(fields.receivedOn);
  if (!received) return "Enter the date the complaint was received.";
  if (received > today) return "The received date cannot be in the future.";
  return null;
}

export async function commitPdfBatch(
  officer: Officer,
  batchId: string,
  items: PdfCommitItem[],
  today = todayInLagos(),
): Promise<{ ok: true; created: number; refs: string[] } | { ok: false; error: string }> {
  const owned = await sql<{ id: string }>("select id from pdf_batches where id = $1 and officer_id = $2", [batchId, officer.id]);
  if (!owned[0]) return { ok: false, error: "That upload has expired. Choose the PDFs again." };
  const chosen = items.filter((item) => item.include);
  if (chosen.length === 0) return { ok: false, error: "Choose at least one complaint to save." };

  const stored = await sql<{ id: string; filename: string; bytes: unknown; summary_source: string }>(
    "select id, filename, bytes, summary_source from pdf_batch_files where batch_id = $1",
    [batchId],
  );
  const byId = new Map(stored.map((row) => [textCell(row.id), row]));

  try {
    return await withTransaction(async (query) => {
      await query("select pg_advisory_xact_lock(748202)");
      const refs = new Set(
        (await query("select ref from cases")).map((row) => textCell(row.ref).toLowerCase()),
      );
      const batchRefs = new Set<string>();
      const created: string[] = [];
      for (const item of chosen) {
        const file = byId.get(item.fileId);
        if (!file) throw new Error("One of the PDFs is no longer in this upload. Nothing was saved.");
        const problem = validFields(item.fields, today);
        if (problem) throw new Error(`${textCell(file.filename)}: ${problem} Nothing was saved.`);
        const received = parseFlexibleDate(item.fields.receivedOn)!;
        let ref = item.fields.ref.trim();
        if (ref === "") ref = await nextRef(query, received);
        const key = ref.toLowerCase();
        if (refs.has(key) || batchRefs.has(key)) {
          throw new Error(`Reference ${ref} is already on the desk or repeated in this save. Nothing was saved.`);
        }
        batchRefs.add(key);
        const storedSource = textCell(file.summary_source);
        const source = storedSource === "gemini" || storedSource === "openai" ? storedSource : "excerpt";
        const summary = item.summary.trim() || excerptSummary(item.fields.details);
        const inserted = await query(
          `insert into cases (
            ref, complainant_name, complainant_email, complainant_phone, complainant_address,
            respondent_name, respondent_email, respondent_address, summary, short_summary, summary_source,
            sector, stage, received_on
          ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'received',$13)
          returning id`,
          [
            ref,
            item.fields.complainantName.trim().slice(0, 160),
            item.fields.complainantEmail.trim().slice(0, 200),
            item.fields.complainantPhone.trim().slice(0, 40),
            item.fields.complainantAddress.trim().slice(0, 400),
            item.fields.respondentName.trim().slice(0, 200),
            item.fields.respondentEmail.trim().slice(0, 200),
            item.fields.respondentAddress.trim().slice(0, 400),
            item.fields.details.trim().slice(0, 8000),
            summary.slice(0, 1200),
            source,
            item.fields.sector.trim(),
            received,
          ],
        );
        const id = textCell(inserted[0]?.id);
        const pdf = bytesOf(file.bytes);
        await query(
          "insert into case_pdfs (case_id, filename, byte_size, bytes) values ($1, $2, $3, $4)",
          [id, textCell(file.filename), pdf.byteLength, Buffer.from(pdf)],
        );
        await query(
          `insert into case_events (case_id, action, from_stage, to_stage, note, channel, occurred_on, actor_email)
           values ($1, 'opened', null, 'received', $2, null, $3, $4)`,
          [id, "Opened from an uploaded PDF.", received, officer.email],
        );
        created.push(ref);
      }
      await query("delete from pdf_batches where id = $1", [batchId]);
      return { ok: true as const, created: created.length, refs: created };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Nothing was saved")) return { ok: false, error: message };
    return { ok: false, error: "The complaints could not be saved. Nothing was saved. Try again." };
  }
}

export async function loadCasePdf(caseId: string): Promise<{ filename: string; bytes: Uint8Array } | null> {
  const rows = await sql<{ filename: string; bytes: unknown }>(
    "select filename, bytes from case_pdfs where case_id = $1 order by id limit 1",
    [caseId],
  );
  if (!rows[0]) return null;
  return { filename: textCell(rows[0].filename), bytes: bytesOf(rows[0].bytes) };
}
