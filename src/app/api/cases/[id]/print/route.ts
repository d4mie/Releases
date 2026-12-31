import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity";
import { getCase } from "@/lib/cases";
import { isOfficer, jsonError, requireOfficer } from "@/lib/http";
import { letterHtml } from "@/lib/letter";
import { loadSettings } from "@/lib/settings";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const officer = await requireOfficer(request);
  if (!isOfficer(officer)) return officer;
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return jsonError("That case was not found.", 404);
  const found = await getCase(id);
  if (!found) return jsonError("That case was not found.", 404);
  const form = await request.formData();
  const subject = String(form.get("subject") ?? "").slice(0, 300);
  const body = String(form.get("body") ?? "");
  if (subject.trim() === "" || body.trim() === "") return jsonError("There is nothing to print.", 400);
  if (body.length > 20000) return jsonError("That letter is too long to print.", 400);
  const settings = await loadSettings();
  const html = letterHtml({ settings, subject, body, ref: found.file.ref });
  await recordActivity({
    kind: "letter_generated",
    actorName: officer.name,
    actorEmail: officer.email,
    detail: `Letter generated for ${found.file.ref}.`,
  });
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
