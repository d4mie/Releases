import { NextResponse } from "next/server";
import { previewUpload } from "@/lib/bulk-import";
import { isOfficer, jsonError, requireOfficer } from "@/lib/http";
import { readUploadForm } from "@/lib/upload";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const upload = await readUploadForm(request);
  if (!upload.ok) return jsonError(upload.error, 400);
  const preview = await previewUpload({
    bytes: upload.bytes,
    filename: upload.filename,
    mapping: upload.mapping || undefined,
  });
  if (!preview.ok) return jsonError(preview.error, 400);
  return NextResponse.json(preview.preview);
}
