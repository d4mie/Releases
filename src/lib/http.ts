import { NextResponse } from "next/server";
import { officerFromToken, readCookie, type Officer } from "./auth";

export function jsonError(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

/** Same-origin writes only. A missing Sec-Fetch-Site header is refused. */
export function csrfError(request: Request): string | null {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  return "This action was blocked. Reload the page and try again.";
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const raw = forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
  return raw.slice(0, 80);
}

export async function readJson(
  request: Request,
  max = 80_000,
): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; error: string }> {
  const claimed = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(claimed) && claimed > max) return { ok: false, error: "That was too long to save." };
  const text = await request.text();
  if (text.length > max) return { ok: false, error: "That was too long to save." };
  if (text.trim() === "") return { ok: true, value: {} };
  try {
    const value = JSON.parse(text) as unknown;
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, error: "The form could not be read. Try again." };
    }
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, error: "The form could not be read. Try again." };
  }
}

export function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function requireOfficer(request: Request): Promise<Officer | NextResponse> {
  const blocked = csrfError(request);
  if (blocked) return jsonError(blocked, 403);
  const officer = await officerFromToken(readCookie(request.headers.get("cookie")));
  if (!officer) return jsonError("Sign in to continue.", 401);
  return officer;
}

export function isOfficer(value: Officer | NextResponse): value is Officer {
  return !(value instanceof NextResponse);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
