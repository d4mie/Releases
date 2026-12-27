import { MAX_IMPORT_BYTES } from "@/domain/import-sheet";

export async function readUploadForm(
  request: Request,
): Promise<
  | { ok: true; bytes: Uint8Array; filename: string; mapping: string; policy: string }
  | { ok: false; error: string }
> {
  const claimed = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(claimed) && claimed > MAX_IMPORT_BYTES + 64_000) {
    return { ok: false, error: "That file is larger than 5 MB. Split it into smaller spreadsheets." };
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { ok: false, error: "The upload could not be read. Choose the spreadsheet again." };
  }
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Choose a spreadsheet to upload." };
  if (file.size === 0) return { ok: false, error: "The file is empty." };
  if (file.size > MAX_IMPORT_BYTES) {
    return { ok: false, error: "That file is larger than 5 MB. Split it into smaller spreadsheets." };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mapping = typeof form.get("mapping") === "string" ? String(form.get("mapping")) : "";
  const policy = typeof form.get("policy") === "string" ? String(form.get("policy")) : "reject";
  return { ok: true, bytes, filename: file.name || "upload", mapping, policy };
}
