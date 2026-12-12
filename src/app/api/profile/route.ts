import { NextResponse } from "next/server";
import { updateOfficerProfile } from "@/lib/auth";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request, 2000);
  if (!body.ok) return jsonError(body.error, 400);
  const result = await updateOfficerProfile(officer.id, { name: str(body.value.name), title: str(body.value.title) });
  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json({ ok: true });
}
