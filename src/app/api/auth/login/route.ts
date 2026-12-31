import { NextResponse } from "next/server";
import { loginOfficer, requestIsSecure, sessionCookie } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { sendSignInAlert } from "@/lib/activity-webhook";
import { clientKey, csrfError, jsonError, readJson, str } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = csrfError(request);
  if (blocked) return jsonError(blocked, 403);
  const body = await readJson(request, 4000);
  if (!body.ok) return jsonError(body.error, 400);
  const email = str(body.value.email);
  const session = await loginOfficer(email, str(body.value.password), clientKey(request));
  if (!session.ok) {
    await recordActivity({ kind: "sign_in_failed", actorEmail: email.trim().toLowerCase().slice(0, 200), detail: "Sign-in failed." });
    return jsonError(session.error, 401);
  }
  await recordActivity({
    kind: "sign_in",
    actorName: session.officer.name,
    actorEmail: session.officer.email,
    detail: "Signed in.",
  });
  await sendSignInAlert({
    event: "sign_in",
    name: session.officer.name,
    email: session.officer.email,
    at: new Date().toISOString(),
    alertKey: `sign_in:${session.officer.id}:${session.token.slice(0, 12)}`,
  });
  const response = NextResponse.json({ ok: true });
  response.headers.set("set-cookie", sessionCookie(session.token, requestIsSecure(request)));
  return response;
}
