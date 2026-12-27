import { NextResponse } from "next/server";
import { templateCsv } from "@/domain/import-sheet";
import { officerFromToken, readCookie } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { templateXlsx } from "@/lib/spreadsheet";

export async function GET(request: Request) {
  const officer = await officerFromToken(readCookie(request.headers.get("cookie")));
  if (!officer) return jsonError("Sign in to continue.", 401);
  const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  if (format === "xlsx") {
    const bytes = await templateXlsx();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": 'attachment; filename="complaints-import-template.xlsx"',
      },
    });
  }
  return new NextResponse(templateCsv(), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="complaints-import-template.csv"',
    },
  });
}
