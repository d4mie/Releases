import { NextResponse } from "next/server";
import { clearSessionCookie, destroySession, officerFromToken, readCookie, requestIsSecure } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { csrfError, jsonError } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = csrfError(request);
  if (blocked) return jsonError(blocked, 403);
  const token = readCookie(request.headers.get("cookie"));
  const officer = await officerFromToken(token);
  if (officer) {
    await recordActivity({
      kind: "sign_out",
      actorName: officer.name,
      actorEmail: officer.email,
      detail: "Signed out.",
    });
  }
  await destroySession(token);
  const response = new NextResponse(null, { status: 303, headers: { location: "/login" } });
  response.headers.append("set-cookie", clearSessionCookie(requestIsSecure(request)));
  return response;
}
