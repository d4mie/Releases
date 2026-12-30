import { NextResponse } from "next/server";
import { officerFromToken, readCookie } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { loadCasePdf } from "@/lib/pdf-upload";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const officer = await officerFromToken(readCookie(request.headers.get("cookie")));
  if (!officer) return jsonError("Sign in to continue.", 401);
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return jsonError("That case was not found.", 404);
  const pdf = await loadCasePdf(id);
  if (!pdf) return jsonError("This case has no PDF attached.", 404);
  const safe = pdf.filename.replace(/[^\w.\- ]+/g, "_");
  return new NextResponse(Buffer.from(pdf.bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${safe}"`,
    },
  });
}
