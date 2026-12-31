import { NextResponse } from "next/server";
import { listActivity } from "@/lib/activity";
import { officerFromToken, readCookie } from "@/lib/auth";
import { jsonError } from "@/lib/http";

export async function GET(request: Request) {
  const officer = await officerFromToken(readCookie(request.headers.get("cookie")));
  if (!officer) return jsonError("Sign in to continue.", 401);
  const page = Number(new URL(request.url).searchParams.get("page") ?? "1");
  const listed = await listActivity(page);
  return NextResponse.json(listed);
}
