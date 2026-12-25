import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { boolCell, sql, textCell, withTransaction } from "./db";

const scryptAsync = promisify(scrypt);
const SESSION_DAYS = 7;
const COOKIE = "desk_session";

export type Officer = {
  id: string;
  email: string;
  name: string;
  title: string;
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("base64url");
  const key = (await scryptAsync(password, salt, 32)) as Buffer;
  return `scrypt$${salt}$${key.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const key = (await scryptAsync(password, salt, 32)) as Buffer;
  const expected = Buffer.from(hash, "base64url");
  if (key.length !== expected.length) return false;
  return timingSafeEqual(key, expected);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function readCookie(header: string | null, name = COOKIE): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function sessionCookie(token: string, secure: boolean): string {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const secureFlag = secure ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secureFlag}`;
}

export function clearSessionCookie(secure: boolean): string {
  const secureFlag = secure ? "; Secure" : "";
  return `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureFlag}`;
}

export function requestIsSecure(request: Request): boolean {
  if (process.env.NODE_ENV === "production") return true;
  const forwarded = request.headers.get("x-forwarded-proto");
  return forwarded === "https" || new URL(request.url).protocol === "https:";
}

function mapOfficer(row: Record<string, unknown>): Officer {
  return {
    id: textCell(row.id),
    email: textCell(row.email),
    name: textCell(row.name),
    title: textCell(row.title),
  };
}

export async function officerCount(): Promise<number> {
  const rows = await sql<{ count: string }>("select count(*)::text as count from officers");
  return Number(rows[0]?.count ?? 0);
}

export async function createOfficer(input: {
  email: string;
  name: string;
  password: string;
  title?: string;
  firstAccount: boolean;
}): Promise<{ ok: true; officer: Officer } | { ok: false; error: string }> {
  const email = normalizeEmail(input.email);
  const name = input.name.trim();
  const title = (input.title ?? "Complaints Officer").trim() || "Complaints Officer";
  if (!validEmail(email)) return { ok: false, error: "Enter a real email address." };
  if (name.length < 2 || name.length > 120) return { ok: false, error: "Enter the officer's name." };
  if (input.password.length < 10 || input.password.length > 200) {
    return { ok: false, error: "Use a password of at least 10 characters." };
  }
  if (title.length > 120) return { ok: false, error: "That title is too long." };
  const passwordHash = await hashPassword(input.password);
  try {
    return await withTransaction(async (query) => {
      if (input.firstAccount) {
        await query("select pg_advisory_xact_lock(481516234)");
        const existing = await query("select count(*)::text as count from officers");
        if (Number(textCell(existing[0]?.count)) > 0) {
          return { ok: false as const, error: "The desk already has a sign-in. Use that email and password." };
        }
      }
      const rows = await query(
        `insert into officers (email, name, title, password_hash)
         values ($1, $2, $3, $4)
         returning id, email, name, title`,
        [email, name, title, passwordHash],
      );
      return { ok: true as const, officer: mapOfficer(rows[0]) };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("officers_email_key") || message.includes("unique")) {
      return { ok: false, error: "That email is already on the desk." };
    }
    return { ok: false, error: "The account could not be created. Try again." };
  }
}

export async function loginOfficer(
  emailRaw: string,
  password: string,
  client = "unknown",
): Promise<{ ok: true; officer: Officer; token: string } | { ok: false; error: string }> {
  const email = normalizeEmail(emailRaw);
  const clientKey = client.trim().slice(0, 80) || "unknown";
  if (!validEmail(email) || password.length === 0 || password.length > 200) {
    return { ok: false, error: "Email or password is not right." };
  }
  const recent = await sql<{ email_count: string; client_count: string }>(
    `select
       count(*) filter (where email = $1 and succeeded = false)::text as email_count,
       count(*) filter (where client_key = $2 and succeeded = false)::text as client_count
     from login_attempts
     where created_at > now() - interval '15 minutes'`,
    [email, clientKey],
  );
  if (Number(recent[0]?.email_count ?? 0) >= 8 || Number(recent[0]?.client_count ?? 0) >= 20) {
    return { ok: false, error: "Too many attempts. Wait a few minutes and try again." };
  }
  const rows = await sql<Record<string, unknown>>(
    "select id, email, name, title, password_hash from officers where email = $1",
    [email],
  );
  const row = rows[0];
  const match = row ? await verifyPassword(password, textCell(row.password_hash)) : false;
  await sql("insert into login_attempts (email, succeeded, client_key) values ($1, $2, $3)", [email, match, clientKey]);
  if (!row || !match) return { ok: false, error: "Email or password is not right." };
  const token = randomBytes(32).toString("base64url");
  await sql(
    `insert into sessions (officer_id, token_hash, expires_at)
     values ($1, $2, now() + interval '7 days')`,
    [row.id, hashToken(token)],
  );
  return { ok: true, officer: mapOfficer(row), token };
}

export async function officerFromToken(token: string | null): Promise<Officer | null> {
  if (!token || token.length < 20) return null;
  const rows = await sql<Record<string, unknown>>(
    `select officers.id, officers.email, officers.name, officers.title
     from sessions
     join officers on officers.id = sessions.officer_id
     where sessions.token_hash = $1 and sessions.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ? mapOfficer(rows[0]) : null;
}

export async function destroySession(token: string | null): Promise<void> {
  if (!token) return;
  await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export async function updateOfficerProfile(
  id: string,
  input: { name: string; title: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = input.name.trim();
  const title = input.title.trim();
  if (name.length < 2 || name.length > 120) return { ok: false, error: "Enter your name." };
  if (title.length < 2 || title.length > 120) return { ok: false, error: "Enter your title as it should appear on letters." };
  await sql("update officers set name = $1, title = $2 where id = $3", [name, title, id]);
  return { ok: true };
}

export async function listOfficers(): Promise<Officer[]> {
  const rows = await sql<Record<string, unknown>>(
    "select id, email, name, title from officers order by id",
  );
  return rows.map(mapOfficer);
}

export { boolCell };
