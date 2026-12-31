import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity";
import { commitUpload, type DuplicatePolicy } from "@/lib/bulk-import";
import { isOfficer, jsonError, requireOfficer } from "@/lib/http";
import { readUploadForm } from "@/lib/upload";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const upload = await readUploadForm(request);
  if (!upload.ok) return jsonError(upload.error, 400);
  const policy: DuplicatePolicy = upload.policy === "skip" ? "skip" : "reject";
  const result = await commitUpload({
    officer,
    bytes: upload.bytes,
    filename: upload.filename,
    mapping: upload.mapping || undefined,
    policy,
  });
  if (result.ok) {
    await recordActivity({
      kind: "cases_imported",
      actorName: officer.name,
      actorEmail: officer.email,
      detail: `${result.imported} cases imported from a spreadsheet.`,
    });
  }
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, invalid: result.invalid ?? [], duplicates: result.duplicates ?? [] },
      { status: 400 },
    );
  }
  return NextResponse.json(result);
}
