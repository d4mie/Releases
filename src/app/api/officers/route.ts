import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity";
import { createOfficer } from "@/lib/auth";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request, 4000);
  if (!body.ok) return jsonError(body.error, 400);
  const created = await createOfficer({
    email: str(body.value.email),
    name: str(body.value.name),
    password: str(body.value.password),
    title: "Complaints Officer",
    firstAccount: false,
  });
  if (!created.ok) return jsonError(created.error, 400);
  await recordActivity({
    kind: "officer_added",
    actorName: officer.name,
    actorEmail: officer.email,
    detail: `Officer ${created.officer.email} added.`,
  });
  return NextResponse.json({ ok: true });
}
