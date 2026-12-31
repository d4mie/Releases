import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity";
import { createCase } from "@/lib/cases";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request, 40_000);
  if (!body.ok) return jsonError(body.error, 400);
  const created = await createCase(officer, {
    complainantName: str(body.value.complainantName),
    complainantEmail: str(body.value.complainantEmail),
    complainantPhone: str(body.value.complainantPhone),
    complainantAddress: str(body.value.complainantAddress),
    respondentName: str(body.value.respondentName),
    respondentEmail: str(body.value.respondentEmail),
    respondentAddress: str(body.value.respondentAddress),
    summary: str(body.value.summary),
    sector: str(body.value.sector),
    receivedOn: str(body.value.receivedOn),
    note: str(body.value.note),
  });
  if (!created.ok) return jsonError(created.error, 400);
  await recordActivity({
    kind: "case_created",
    actorName: officer.name,
    actorEmail: officer.email,
    detail: `Case ${created.ref} created.`,
  });
  return NextResponse.json(created);
}
