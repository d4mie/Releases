import { extractText, getDocumentProxy } from "unpdf";

export const MAX_PDF_FILES = 60;
export const MAX_PDF_BYTES = 8 * 1024 * 1024;
export const MAX_BATCH_BYTES = 48 * 1024 * 1024;

export type PdfRead =
  | { ok: true; text: string; scanned: boolean }
  | { ok: false; error: string };

function looksLikePdf(bytes: Uint8Array): boolean {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 5));
  return head === "%PDF-";
}

export async function readPdf(bytes: Uint8Array, filename: string): Promise<PdfRead> {
  if (!filename.toLowerCase().endsWith(".pdf") || !looksLikePdf(bytes)) {
    return { ok: false, error: "This file is not a PDF." };
  }
  if (bytes.byteLength === 0) return { ok: false, error: "This PDF is empty." };
  if (bytes.byteLength > MAX_PDF_BYTES) return { ok: false, error: "This PDF is larger than 8 MB." };
  try {
    const pdf = await getDocumentProxy(bytes);
    const extracted = await extractText(pdf, { mergePages: true });
    const text = (Array.isArray(extracted.text) ? extracted.text.join("\n") : String(extracted.text ?? "")).trim();
    if (text.replace(/\s+/g, "").length < 20) {
      return { ok: true, text: "", scanned: true };
    }
    return { ok: true, text, scanned: false };
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (message.includes("password") || message.includes("encrypt")) {
      return { ok: false, error: "This PDF is password-protected. Remove the password and upload it again." };
    }
    return { ok: false, error: "This PDF could not be read. It may be damaged." };
  }
}
