import { NextResponse } from "next/server";
import { isOfficer, jsonError, requireOfficer } from "@/lib/http";
import { previewPdfBatch } from "@/lib/pdf-upload";
import { MAX_BATCH_BYTES, MAX_PDF_FILES } from "@/lib/pdf-read";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const claimed = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(claimed) && claimed > MAX_BATCH_BYTES + 200_000) {
    return jsonError("This batch is larger than 48 MB. Split it into smaller uploads.", 400);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("The upload could not be read. Choose the PDFs again.", 400);
  }
  const files = form.getAll("files").filter((value): value is File => value instanceof File);
  if (files.length > MAX_PDF_FILES) {
    return jsonError(`This batch has ${files.length} files. The limit is ${MAX_PDF_FILES} PDFs.`, 400);
  }
  const loaded = [];
  for (const file of files) {
    loaded.push({ filename: file.name || "upload.pdf", bytes: new Uint8Array(await file.arrayBuffer()) });
  }
  const preview = await previewPdfBatch(officer, loaded);
  if (!preview.ok) return jsonError(preview.error, 400);
  return NextResponse.json(preview);
}
