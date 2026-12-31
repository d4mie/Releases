import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";

pg.types.setTypeParser(1082, (value) => value);
pg.types.setTypeParser(1114, (value) => value);
pg.types.setTypeParser(1184, (value) => value);

export type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

type Cache = { dbPool?: pg.Pool; dbLocal?: Promise<PGlite>; dbQueue?: Promise<unknown> };
const cache = globalThis as unknown as Cache;

function serial<T>(fn: () => Promise<T>): Promise<T> {
  const previous = cache.dbQueue ?? Promise.resolve();
  const run = previous.then(fn, fn);
  cache.dbQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function dateCell(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value));
  return match ? match[1] : null;
}

export function textCell(value: unknown): string {
  return value == null ? "" : String(value);
}

export function boolCell(value: unknown): boolean {
  return value === true || value === "t" || value === "true";
}

function pool(): pg.Pool {
  cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
  return cache.dbPool;
}

async function localDb(): Promise<PGlite> {
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return cache.dbLocal;
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  if (databaseUrl !== "") {
    return (await pool().query(text, params)).rows as T[];
  }
  return serial(async () => (await (await localDb()).query<T>(text, params)).rows);
}

async function startLocal(): Promise<PGlite> {
  const memory = process.env.DESK_DB_MEMORY === "1" || process.env.NODE_ENV === "production";
  const db = new PGlite(memory ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name),
    );
    const files = (await readdir("migrations").catch(() => [])).filter((file) => file.endsWith(".sql")).sort();
    for (const file of files.filter((name) => !done.has(name))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}

export async function withTransaction<T>(fn: (query: Query) => Promise<T>): Promise<T> {
  if (databaseUrl !== "") {
    const client = await pool().connect();
    try {
      await client.query("begin");
      const query: Query = async (text, params = []) =>
        (await client.query(text, params)).rows as Record<string, unknown>[];
      const result = await fn(query);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  return serial(async () => {
    const db = await localDb();
    return db.transaction(async (tx) => {
      const query: Query = async (text, params = []) =>
        (await tx.query<Record<string, unknown>>(text, params)).rows;
      return fn(query);
    });
  });
}

export async function resetDatabaseForTests(): Promise<void> {
  if (process.env.DESK_DB_MEMORY !== "1") {
    throw new Error("Refusing to wipe a database that is not the in-memory test database.");
  }
  await sql("select 1");
  await sql(
    `truncate table
      activity_events, pdf_batch_files, pdf_batches, case_pdfs, ai_calls, case_events, cases, case_counters, sessions, login_attempts,
      officers, templates, holidays, settings
     restart identity cascade`,
  );
}
