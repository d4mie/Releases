import { NextResponse } from "next/server";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";
import { saveSettings } from "@/lib/settings";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request, 8000);
  if (!body.ok) return jsonError(body.error, 400);
  const mode = str(body.value.deadlineMode);
  const result = await saveSettings({
    officeName: str(body.value.officeName),
    officeAddress: str(body.value.officeAddress),
    officePhone: str(body.value.officePhone),
    officeEmail: str(body.value.officeEmail),
    deadlineMode: mode === "working" ? "working" : "calendar",
  });
  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json({ ok: true });
}
