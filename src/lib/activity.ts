import { sql, textCell } from "./db";

export const ACTIVITY_PAGE_SIZE = 50;

export type ActivityEvent = {
  id: string;
  kind: string;
  actorName: string;
  actorEmail: string;
  detail: string;
  createdAt: string;
};

const SECRET_NAMES = [
  "DESK_ACTIVITY_WEBHOOK_SECRET",
  "COMPLAINTS_DESK_SETUP_CODE_NEW",
  "COMPLAINTS_DESK_SETUP_CODE",
  "DESK_SETUP_CODE",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
];

export function safeDetail(detail: string): string {
  let text = detail.replace(/\s+/g, " ").trim().slice(0, 240);
  for (const name of SECRET_NAMES) {
    const value = process.env[name]?.trim() ?? "";
    if (value !== "" && text.includes(value)) text = text.split(value).join("[removed]");
  }
  if (/password|setup code|bearer\s+\S+/i.test(text)) return "Details withheld.";
  return text;
}

export async function recordActivity(input: {
  kind: string;
  actorName?: string;
  actorEmail?: string;
  detail?: string;
  alertKey?: string;
}): Promise<boolean> {
  try {
    await sql(
      `insert into activity_events (kind, actor_name, actor_email, detail, alert_key)
       values ($1, $2, $3, $4, $5)`,
      [
        input.kind.slice(0, 60),
        (input.actorName ?? "").slice(0, 120),
        (input.actorEmail ?? "").slice(0, 200),
        safeDetail(input.detail ?? ""),
        input.alertKey ?? null,
      ],
    );
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (input.alertKey && (message.includes("unique") || message.includes("activity_events_alert_key"))) return false;
    return false;
  }
}

export async function listActivity(page = 1): Promise<{
  events: ActivityEvent[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const counted = await sql<{ total: string }>("select count(*)::text as total from activity_events where kind <> 'alert_claimed'");
  const total = Number(counted[0]?.total ?? 0);
  const pageSize = ACTIVITY_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const rows = await sql<Record<string, unknown>>(
    `select id, kind, actor_name, actor_email, detail, created_at
     from activity_events
     where kind <> 'alert_claimed'
     order by created_at desc, id desc
     limit $1 offset $2`,
    [pageSize, (safePage - 1) * pageSize],
  );
  return {
    events: rows.map((row) => ({
      id: textCell(row.id),
      kind: textCell(row.kind),
      actorName: textCell(row.actor_name),
      actorEmail: textCell(row.actor_email),
      detail: textCell(row.detail),
      createdAt: textCell(row.created_at),
    })),
    total,
    page: safePage,
    pageSize,
  };
}
