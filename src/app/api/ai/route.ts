import { NextResponse } from "next/server";
import { classifyReply, mandateCheck, polishDraft } from "@/lib/ai";
import { getCase } from "@/lib/cases";
import { isOfficer, jsonError, readJson, requireOfficer, str } from "@/lib/http";
import { sql, textCell } from "@/lib/db";

async function allowAiCall(officerId: string): Promise<boolean> {
  const recent = await sql<{ count: string }>(
    `select count(*)::text as count from ai_calls
     where officer_id = $1 and created_at > now() - interval '1 hour'`,
    [officerId],
  );
  if (Number(textCell(recent[0]?.count)) >= 30) return false;
  await sql("insert into ai_calls (officer_id) values ($1)", [officerId]);
  return true;
}

export async function POST(request: Request) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const body = await readJson(request, 40_000);
  if (!body.ok) return jsonError(body.error, 400);
  if (!(await allowAiCall(officer.id))) {
    return jsonError("Too many assist requests. Wait a while and try again.", 429);
  }
  const task = str(body.value.task);
  if (task === "mandate") {
    const caseId = str(body.value.caseId);
    if (!/^\d+$/.test(caseId)) return jsonError("That case was not found.", 404);
    const found = await getCase(caseId);
    if (!found) return jsonError("That case was not found.", 404);
    const result = await mandateCheck(found.file.summary, found.file.sector);
    if (result.error) return jsonError(result.error, 502);
    return NextResponse.json({ text: result.text, mode: result.mode });
  }
  if (task === "classify") {
    const text = str(body.value.text).trim();
    if (text.length < 8) return jsonError("Paste the reply first.", 400);
    const result = await classifyReply(text);
    if (result.error) return jsonError(result.error, 502);
    const label = result.classification ? `Reading: ${result.classification.replaceAll("_", " ")}.\n\n` : "";
    return NextResponse.json({ text: `${label}${result.text}`, mode: result.mode });
  }
  if (task === "polish") {
    const text = str(body.value.text).trim();
    if (text.length < 20) return jsonError("There is not enough draft to polish.", 400);
    const result = await polishDraft(text);
    if (result.error) return jsonError(result.error, 400);
    return NextResponse.json({ text: result.text });
  }
  return jsonError("That assist is not available.", 400);
}
