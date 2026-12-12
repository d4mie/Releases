import { NextResponse } from "next/server";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";
import { removeHoliday } from "@/lib/settings";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request, 2000);
  if (!body.ok) return jsonError(body.error, 400);
  const result = await removeHoliday(str(body.value.date));
  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json({ ok: true });
}
