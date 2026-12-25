import { NextResponse } from "next/server";
import { loginOfficer, requestIsSecure, sessionCookie } from "@/lib/auth";
import { clientKey, csrfError, jsonError, readJson, str } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = csrfError(request);
  if (blocked) return jsonError(blocked, 403);
  const body = await readJson(request, 4000);
  if (!body.ok) return jsonError(body.error, 400);
  const session = await loginOfficer(str(body.value.email), str(body.value.password), clientKey(request));
  if (!session.ok) return jsonError(session.error, 401);
  const response = NextResponse.json({ ok: true });
  response.headers.set("set-cookie", sessionCookie(session.token, requestIsSecure(request)));
  return response;
}
