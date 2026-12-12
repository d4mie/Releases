import { NextResponse } from "next/server";
import { addNote } from "@/lib/cases";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request);
  if (!body.ok) return jsonError(body.error, 400);
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return jsonError("That case was not found.", 404);
  const result = await addNote(id, officer, { note: str(body.value.note), actionDate: str(body.value.actionDate) });
  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json(result);
}
