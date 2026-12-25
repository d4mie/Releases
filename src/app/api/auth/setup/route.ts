import { NextResponse } from "next/server";
import { createOfficer, officerCount, requestIsSecure, sessionCookie } from "@/lib/auth";
import { clientKey, csrfError, jsonError, readJson, str } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = csrfError(request);
  if (blocked) return jsonError(blocked, 403);
  if ((await officerCount()) > 0) return jsonError("The desk already has a sign-in. Use that email and password.", 403);
  const body = await readJson(request, 4000);
  if (!body.ok) return jsonError(body.error, 400);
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
  const response = NextResponse.json({ ok: true });
  response.headers.set("set-cookie", sessionCookie(session.token, requestIsSecure(request)));
  return response;
}
