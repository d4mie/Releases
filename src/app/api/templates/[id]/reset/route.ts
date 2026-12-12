import { NextResponse } from "next/server";
import { isOfficer, jsonError, requireOfficer } from "@/lib/http";
import { resetTemplate } from "@/lib/settings";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const { id } = await context.params;
  if (!/^[a-z0-9_]+$/.test(id)) return jsonError("That template was not found.", 404);
  const result = await resetTemplate(id);
  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json({ ok: true });
}
