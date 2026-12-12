import { NextResponse } from "next/server";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";
import { addHoliday } from "@/lib/settings";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request, 2000);
  if (!body.ok) return jsonError(body.error, 400);
  const result = await addHoliday(str(body.value.date), str(body.value.name));
  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json({ ok: true });
}
