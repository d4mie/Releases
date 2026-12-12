import { NextResponse } from "next/server";
import { clearSessionCookie, destroySession, readCookie, requestIsSecure } from "@/lib/auth";
import { csrfError, jsonError } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = csrfError(request);
  if (blocked) return jsonError(blocked, 403);
  await destroySession(readCookie(request.headers.get("cookie")));
  const response = new NextResponse(null, { status: 303, headers: { location: "/login" } });
  response.headers.append("set-cookie", clearSessionCookie(requestIsSecure(request)));
  return response;
}
