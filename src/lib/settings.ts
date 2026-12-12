import type { DeadlineMode } from "@/domain/deadlines";
import { isIsoDate } from "@/domain/dates";
import { defaultHolidays, type Holiday } from "@/domain/holidays";
import { TEMPLATE_SEEDS, templateSeed, type TemplateAudience } from "@/domain/templates";
import { dateCell, sql, textCell, boolCell, type Query } from "./db";

export type DeskSettings = {
  officeName: string;
  officeAddress: string;
  officePhone: string;
  officeEmail: string;
  deadlineMode: DeadlineMode;
};

const DEFAULTS: DeskSettings = {
  officeName: "Consumer Complaints Desk",
  officeAddress: "Set your office address in Settings",
  officePhone: "Set your phone in Settings",
  officeEmail: "Set your official email in Settings",
  deadlineMode: "calendar",
};

async function readSettingMap(query: Query): Promise<Map<string, string>> {
  const rows = await query("select key, value from settings");
  return new Map(rows.map((row) => [textCell(row.key), textCell(row.value)]));
}

export async function loadSettings(query: Query = sql): Promise<DeskSettings> {
  const map = await readSettingMap(query);
  const mode = map.get("deadline_mode");
  return {
    officeName: map.get("office_name") || DEFAULTS.officeName,
    officeAddress: map.get("office_address") || DEFAULTS.officeAddress,
    officePhone: map.get("office_phone") || DEFAULTS.officePhone,
    officeEmail: map.get("office_email") || DEFAULTS.officeEmail,
    deadlineMode: mode === "working" ? "working" : "calendar",
  };
}

export async function saveSettings(input: DeskSettings): Promise<{ ok: true } | { ok: false; error: string }> {
  const officeName = input.officeName.trim();
  const officeAddress = input.officeAddress.trim();
  const officePhone = input.officePhone.trim();
  const officeEmail = input.officeEmail.trim();
  if (officeName.length < 2 || officeName.length > 160) return { ok: false, error: "Enter the office name for the letterhead." };
  if (officeAddress.length > 400 || officePhone.length > 80 || officeEmail.length > 200) {
    return { ok: false, error: "One of the letterhead fields is too long." };
  }
  if (input.deadlineMode !== "calendar" && input.deadlineMode !== "working") {
    return { ok: false, error: "Choose calendar days or working days." };
  }
  const pairs: [string, string][] = [
    ["office_name", officeName],
    ["office_address", officeAddress],
    ["office_phone", officePhone],
    ["office_email", officeEmail],
    ["deadline_mode", input.deadlineMode],
  ];
  for (const [key, value] of pairs) {
    await sql(
      `insert into settings (key, value) values ($1, $2)
       on conflict (key) do update set value = excluded.value`,
      [key, value],
    );
  }
  return { ok: true };
}

export async function holidayDates(query: Query = sql): Promise<Set<string>> {
  const rows = await query("select holiday_date from holidays");
  const dates = rows.map((row) => dateCell(row.holiday_date)).filter((date): date is string => date != null);
  return new Set(dates);
}

export async function listHolidays(): Promise<Holiday[]> {
  const rows = await sql<Record<string, unknown>>(
    "select holiday_date, name, provisional from holidays order by holiday_date",
  );
  return rows.map((row) => ({
    date: dateCell(row.holiday_date) ?? "",
    name: textCell(row.name),
    provisional: boolCell(row.provisional),
  }));
}

export async function addHoliday(date: string, name: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const label = name.trim();
  if (!isIsoDate(date)) return { ok: false, error: "Enter a real holiday date." };
  if (label.length < 2 || label.length > 160) return { ok: false, error: "Name the holiday." };
  await sql(
    `insert into holidays (holiday_date, name, provisional) values ($1, $2, false)
     on conflict (holiday_date) do update set name = excluded.name, provisional = false`,
    [date, label],
  );
  return { ok: true };
}

export async function removeHoliday(date: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isIsoDate(date)) return { ok: false, error: "That date is not on the calendar." };
  await sql("delete from holidays where holiday_date = $1", [date]);
  return { ok: true };
}

export type StoredTemplate = {
  id: string;
  name: string;
  description: string;
  audience: TemplateAudience;
  subject: string;
  body: string;
  customized: boolean;
};

function mapTemplate(row: Record<string, unknown>): StoredTemplate {
  const audience = textCell(row.audience);
  return {
    id: textCell(row.id),
    name: textCell(row.name),
    description: textCell(row.description),
    audience: audience === "complainant" || audience === "respondent" || audience === "either" || audience === "internal"
      ? audience
      : "complainant",
    subject: textCell(row.subject),
    body: textCell(row.body),
    customized: boolCell(row.customized),
  };
}

export async function listTemplates(): Promise<StoredTemplate[]> {
  const rows = await sql<Record<string, unknown>>(
    "select id, name, description, audience, subject, body, customized from templates order by id",
  );
  return rows.map(mapTemplate);
}

export async function getTemplate(id: string): Promise<StoredTemplate | null> {
  const rows = await sql<Record<string, unknown>>(
    "select id, name, description, audience, subject, body, customized from templates where id = $1",
    [id],
  );
  return rows[0] ? mapTemplate(rows[0]) : null;
}

export async function saveTemplate(
  id: string,
  subject: string,
  body: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const nextSubject = subject.trim();
  const nextBody = body.trim();
  if (nextSubject.length < 2 || nextSubject.length > 200) return { ok: false, error: "Enter a subject line." };
  if (nextBody.length < 20 || nextBody.length > 20000) return { ok: false, error: "The letter is empty or too long." };
  const rows = await sql("update templates set subject = $2, body = $3, customized = true, updated_at = now() where id = $1 returning id", [
    id,
    nextSubject,
    nextBody,
  ]);
  if (rows.length === 0) return { ok: false, error: "That template was not found." };
  return { ok: true };
}

export async function resetTemplate(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const seed = templateSeed(id);
  if (!seed) return { ok: false, error: "That template was not found." };
  await sql(
    `update templates set subject = $2, body = $3, customized = false, updated_at = now() where id = $1`,
    [id, seed.subject, seed.body],
  );
  return { ok: true };
}

export async function ensureDeskContent(): Promise<void> {
  for (const seed of TEMPLATE_SEEDS) {
    await sql(
      `insert into templates (id, name, description, audience, subject, body, customized)
       values ($1, $2, $3, $4, $5, $6, false)
       on conflict (id) do nothing`,
      [seed.id, seed.name, seed.description, seed.audience, seed.subject, seed.body],
    );
  }
  const holidayCount = await sql<{ count: string }>("select count(*)::text as count from holidays");
  if (Number(holidayCount[0]?.count ?? 0) === 0) {
    const seeded = await sql<{ value: string }>("select value from settings where key = 'holidays_seeded'");
    if (seeded[0]?.value !== "yes") {
      for (const holiday of defaultHolidays()) {
        await sql(
          `insert into holidays (holiday_date, name, provisional) values ($1, $2, $3)
           on conflict (holiday_date) do nothing`,
          [holiday.date, holiday.name, holiday.provisional],
        );
      }
      await sql(
        `insert into settings (key, value) values ('holidays_seeded', 'yes')
         on conflict (key) do nothing`,
      );
    }
  }
}
