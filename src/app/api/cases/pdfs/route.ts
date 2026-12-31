import { NextResponse } from "next/server";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";
import { recordActivity } from "@/lib/activity";
import { commitPdfBatch, type PdfCommitItem } from "@/lib/pdf-upload";
import { emptyFields, type PdfFields } from "@/domain/pdf-fields";

function fieldsOf(value: unknown): PdfFields {
  const fields = emptyFields();
  if (value == null || typeof value !== "object") return fields;
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(fields) as (keyof PdfFields)[]) fields[key] = str(record[key]);
  return fields;
}

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request, 400_000);
  if (!body.ok) return jsonError(body.error, 400);
  const rawItems = Array.isArray(body.value.items) ? body.value.items : [];
  const items: PdfCommitItem[] = rawItems.map((raw) => {
    const item = raw != null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const source = str(item.summarySource);
    return {
      fileId: str(item.fileId),
      include: item.include === true,
      fields: fieldsOf(item.fields),
      summary: str(item.summary),
      summarySource: source === "gemini" || source === "openai" || source === "excerpt" ? source : "excerpt",
    };
  });
  const result = await commitPdfBatch(officer, str(body.value.batchId), items);
  if (!result.ok) return jsonError(result.error, 400);
  await recordActivity({
    kind: "pdf_uploaded",
    actorName: officer.name,
    actorEmail: officer.email,
    detail: `${result.created} cases opened from uploaded PDFs.`,
  });
  return NextResponse.json(result);
}
