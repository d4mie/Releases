import { NextResponse } from "next/server";
import { clearSampleCases } from "@/lib/cases";
import { isOfficer, jsonError, requireOfficer } from "@/lib/http";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const result = await clearSampleCases();
  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json(result);
}
