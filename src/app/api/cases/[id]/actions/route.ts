import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity";
import { applyAction, getCase } from "@/lib/cases";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request);
  if (!body.ok) return jsonError(body.error, 400);
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return jsonError("That case was not found.", 404);
  const result = await applyAction(id, officer, {
    action: str(body.value.action),
    actionDate: str(body.value.actionDate),
    channel: str(body.value.channel) || null,
    reason: str(body.value.reason),
  });
  if (!result.ok) return jsonError(result.error, 400);
  const found = await getCase(id);
  await recordActivity({
    kind: "stage_changed",
    actorName: officer.name,
    actorEmail: officer.email,
    detail: found ? `Case ${found.file.ref} moved on.` : "A case stage changed.",
  });
  return NextResponse.json(result);
}
