import { NextResponse } from "next/server";
import { officerFromToken, readCookie } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { exportCsv } from "@/lib/reports";

export async function GET(request: Request) {
  const officer = await officerFromToken(readCookie(request.headers.get("cookie")));
  if (!officer) return jsonError("Sign in to continue.", 401);
  const csv = await exportCsv();
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": "attachment; filename=\"complaints-desk.csv\"",
    },
  });
}
