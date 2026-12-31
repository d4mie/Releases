import { NextResponse } from "next/server";
import { createOfficer, officerCount, requestIsSecure, sessionCookie } from "@/lib/auth";
import { clientKey, csrfError, jsonError, readJson, str } from "@/lib/http";
import { configuredSetupCode, setupCodeMatches } from "@/lib/setup-code";
import { recordActivity } from "@/lib/activity";
import { sendSignInAlert } from "@/lib/activity-webhook";
import { sql } from "@/lib/db";

export async function POST(request: Request) {
  const blocked = csrfError(request);
  if (blocked) return jsonError(blocked, 403);
  if ((await officerCount()) > 0) return jsonError("The desk already has a sign-in. Use that email and password.", 403);
  const body = await readJson(request, 4000);
  if (!body.ok) return jsonError(body.error, 400);
  const expected = configuredSetupCode();
  if (expected === "") return jsonError("The first account cannot be created until the setup code is set.", 503);
  const client = clientKey(request);
  const recent = await sql<{ count: string }>(
    `select count(*)::text as count from login_attempts
     where email = 'setup' and succeeded = false and client_key = $1
       and created_at > now() - interval '15 minutes'`,
    [client],
  );
  if (Number(recent[0]?.count ?? 0) >= 8) {
    return jsonError("Too many attempts. Wait a few minutes and try again.", 429);
  }
  const given = str(body.value.setupCode);
  const matched = setupCodeMatches(given, expected);
  await sql("insert into login_attempts (email, succeeded, client_key) values ('setup', $1, $2)", [matched, client]);
  if (!matched) {
    await recordActivity({ kind: "setup_failed", detail: "First-account setup failed." });
    return jsonError("That setup code is not right.", 403);
  }
  const created = await createOfficer({
    email: str(body.value.email),
    name: str(body.value.name),
    title: str(body.value.title),
    password: str(body.value.password),
    firstAccount: true,
  });
  if (!created.ok) return jsonError(created.error, 400);
  const { loginOfficer } = await import("@/lib/auth");
  const session = await loginOfficer(str(body.value.email), str(body.value.password), clientKey(request));
  if (!session.ok) return jsonError(session.error, 400);
  await recordActivity({
    kind: "first_account_created",
    actorName: session.officer.name,
    actorEmail: session.officer.email,
    detail: "First desk account created.",
  });
  await sendSignInAlert({
    event: "first_account_created",
    name: session.officer.name,
    email: session.officer.email,
    at: new Date().toISOString(),
    alertKey: `first_account:${session.officer.id}`,
  });
  const response = NextResponse.json({ ok: true });
  response.headers.set("set-cookie", sessionCookie(session.token, requestIsSecure(request)));
  return response;
}
