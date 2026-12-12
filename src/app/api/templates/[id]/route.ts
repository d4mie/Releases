import { NextResponse } from "next/server";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";
import { saveTemplate } from "@/lib/settings";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request, 40_000);
  if (!body.ok) return jsonError(body.error, 400);
  const { id } = await context.params;
  if (!/^[a-z0-9_]+$/.test(id)) return jsonError("That template was not found.", 404);
  const result = await saveTemplate(id, str(body.value.subject), str(body.value.body));
  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json({ ok: true });
}
