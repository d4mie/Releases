import { deadlineStatus, type DeadlineMode, type DeadlineStatus } from "@/domain/deadlines";
import { isIsoDate, todayInLagos } from "@/domain/dates";
import { ACTION_META, SECTORS } from "@/domain/labels";
import {
  isActionId,
  isStage,
  transition,
  type ActionId,
  type Stage,
  type TransitionSuccess,
} from "@/domain/workflow";
import type { Officer } from "./auth";
import { boolCell, dateCell, sql, textCell, withTransaction, type Query } from "./db";
import { holidayDates, loadSettings } from "./settings";

export type CaseFile = {
  id: string;
  ref: string;
  complainantName: string;
  complainantEmail: string;
  complainantPhone: string;
  complainantAddress: string;
  respondentName: string;
  respondentEmail: string;
  respondentAddress: string;
  summary: string;
  shortSummary: string;
  summarySource: string;
  pdfName: string | null;
  sector: string;
  stage: Stage;
  receivedOn: string;
  deadlineOn: string | null;
  deadlineKind: "respondent_reply" | "reminder_reply" | null;
  deadlineMode: DeadlineMode | null;
  isSample: boolean;
  closedAt: string | null;
  updatedAt: string;
};

export type CaseEvent = {
  id: string;
  action: string;
  fromStage: string | null;
  toStage: string;
  note: string;
  channel: string | null;
  occurredOn: string;
  actorEmail: string;
  createdAt: string;
};

const CASE_COLUMNS = `id, ref, complainant_name, complainant_email, complainant_phone, complainant_address,
  respondent_name, respondent_email, respondent_address, summary, short_summary, summary_source, sector, stage, received_on,
  deadline_on, deadline_kind, deadline_mode, is_sample, closed_at, updated_at`;

function mapCase(row: Record<string, unknown>): CaseFile {
  const stage = textCell(row.stage);
  if (!isStage(stage)) throw new Error("A case is stored with a stage this desk does not know.");
  const kind = textCell(row.deadline_kind);
  const mode = textCell(row.deadline_mode);
  return {
    id: textCell(row.id),
    ref: textCell(row.ref),
    complainantName: textCell(row.complainant_name),
    complainantEmail: textCell(row.complainant_email),
    complainantPhone: textCell(row.complainant_phone),
    complainantAddress: textCell(row.complainant_address),
    respondentName: textCell(row.respondent_name),
    respondentEmail: textCell(row.respondent_email),
    respondentAddress: textCell(row.respondent_address),
    summary: textCell(row.summary),
    shortSummary: textCell(row.short_summary),
    summarySource: textCell(row.summary_source),
    pdfName: null,
    sector: textCell(row.sector),
    stage,
    receivedOn: dateCell(row.received_on) ?? "",
    deadlineOn: dateCell(row.deadline_on),
    deadlineKind: kind === "respondent_reply" || kind === "reminder_reply" ? kind : null,
    deadlineMode: mode === "calendar" || mode === "working" ? mode : null,
    isSample: boolCell(row.is_sample),
    closedAt: row.closed_at == null ? null : textCell(row.closed_at),
    updatedAt: textCell(row.updated_at),
  };
}

function mapEvent(row: Record<string, unknown>): CaseEvent {
  return {
    id: textCell(row.id),
    action: textCell(row.action),
    fromStage: row.from_stage == null ? null : textCell(row.from_stage),
    toStage: textCell(row.to_stage),
    note: textCell(row.note),
    channel: row.channel == null ? null : textCell(row.channel),
    occurredOn: dateCell(row.occurred_on) ?? "",
    actorEmail: textCell(row.actor_email),
    createdAt: textCell(row.created_at),
  };
}

export function clockOf(file: CaseFile, today = todayInLagos()): DeadlineStatus {
  if (file.stage !== "with_respondent" && file.stage !== "reminder_sent") return "none";
  return deadlineStatus(file.deadlineOn, today);
}

export async function nextRef(query: Query, receivedOn: string): Promise<string> {
  const year = Number(receivedOn.slice(0, 4));
  await query("select pg_advisory_xact_lock(748200, $1)", [year]);
  const rows = await query(
    `insert into case_counters (year, last_value) values ($1, 1)
     on conflict (year) do update set last_value = case_counters.last_value + 1
     returning last_value`,
    [year],
  );
  const value = Number(textCell(rows[0]?.last_value));
  return `CCD-${year}-${String(value).padStart(4, "0")}`;
}

export type NewCaseInput = {
  complainantName: string;
  complainantEmail: string;
  complainantPhone: string;
  complainantAddress: string;
  respondentName: string;
  respondentEmail: string;
  respondentAddress: string;
  summary: string;
  sector: string;
  receivedOn: string;
  note: string;
  isSample?: boolean;
};

function clean(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function validateNewCase(
  input: NewCaseInput,
  today: string,
): { ok: true; value: NewCaseInput } | { ok: false; error: string } {
  const complainantName = clean(input.complainantName, 160);
  const respondentName = clean(input.respondentName, 200);
  const summary = clean(input.summary, 8000);
  const sector = clean(input.sector, 80);
  const complainantEmail = clean(input.complainantEmail, 200);
  const respondentEmail = clean(input.respondentEmail, 200);
  if (complainantName.length < 2) return { ok: false, error: "Enter the complainant's name." };
  if (respondentName.length < 2) return { ok: false, error: "Enter the respondent company." };
  if (summary.length < 10) return { ok: false, error: "Write a short summary of the complaint." };
  if (sector.length < 2) return { ok: false, error: "Choose a sector." };
  if (!(SECTORS as readonly string[]).includes(sector)) return { ok: false, error: "Choose a sector from the list." };
  if (!isIsoDate(input.receivedOn)) return { ok: false, error: "Enter the date the complaint was received." };
  if (input.receivedOn > today) return { ok: false, error: "The received date cannot be in the future." };
  const emailOk = (value: string) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  if (!emailOk(complainantEmail)) return { ok: false, error: "The complainant's email does not look right." };
  if (!emailOk(respondentEmail)) return { ok: false, error: "The respondent's email does not look right." };
  return {
    ok: true,
    value: {
      ...input,
      complainantName,
      complainantEmail,
      complainantPhone: clean(input.complainantPhone, 40),
      complainantAddress: clean(input.complainantAddress, 400),
      respondentName,
      respondentEmail,
      respondentAddress: clean(input.respondentAddress, 400),
      summary,
      sector,
      note: clean(input.note, 4000),
    },
  };
}

export async function createCase(
  officer: Officer,
  input: NewCaseInput,
  today = todayInLagos(),
): Promise<{ ok: true; id: string; ref: string } | { ok: false; error: string }> {
  const checked = validateNewCase(input, today);
  if (!checked.ok) return checked;
  const value = checked.value;
  try {
    return await withTransaction(async (query) => {
      const ref = await nextRef(query, value.receivedOn);
      const rows = await query(
        `insert into cases (
          ref, complainant_name, complainant_email, complainant_phone, complainant_address,
          respondent_name, respondent_email, respondent_address, summary, sector, stage, received_on, is_sample
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'received',$11,$12)
        returning id`,
        [
          ref,
          value.complainantName,
          value.complainantEmail,
          value.complainantPhone,
          value.complainantAddress,
          value.respondentName,
          value.respondentEmail,
          value.respondentAddress,
          value.summary,
          value.sector,
          value.receivedOn,
          value.isSample === true,
        ],
      );
      const id = textCell(rows[0]?.id);
      await query(
        `insert into case_events (case_id, action, from_stage, to_stage, note, channel, occurred_on, actor_email)
         values ($1, 'opened', null, 'received', $2, null, $3, $4)`,
        [id, value.note, value.receivedOn, officer.email],
      );
      return { ok: true as const, id, ref };
    });
  } catch {
    return { ok: false, error: "The case could not be saved. Try again." };
  }
}

export async function getCase(id: string): Promise<{ file: CaseFile; events: CaseEvent[] } | null> {
  const rows = await sql<Record<string, unknown>>(`select ${CASE_COLUMNS} from cases where id = $1`, [id]);
  if (!rows[0]) return null;
  const pdf = await sql<{ filename: string }>("select filename from case_pdfs where case_id = $1 order by id limit 1", [id]);
  const events = await sql<Record<string, unknown>>(
    `select id, action, from_stage, to_stage, note, channel, occurred_on, actor_email, created_at
     from case_events where case_id = $1 order by occurred_on, id`,
    [id],
  );
  const file = mapCase(rows[0]);
  file.pdfName = pdf[0] ? textCell(pdf[0].filename) : null;
  return { file, events: events.map(mapEvent) };
}

export type CaseFilters = {
  q: string;
  stage: string;
  sector: string;
  clock: string;
};

export const CASE_PAGE_SIZE = 50;

export async function listCases(
  filters: CaseFilters,
  today = todayInLagos(),
  page = 1,
): Promise<{ files: CaseFile[]; total: number; page: number; pageSize: number }> {
  const q = filters.q.trim().slice(0, 120).replace(/[%_\\]/g, "");
  const like = q === "" ? "" : `%${q}%`;
  const stage = isStage(filters.stage) ? filters.stage : "";
  const sector = filters.sector.trim().slice(0, 80);
  const clock = filters.clock;
  const where = `where ($1 = '' or ref ilike $2 or complainant_name ilike $2 or respondent_name ilike $2 or summary ilike $2 or short_summary ilike $2)
       and ($3 = '' or stage = $3)
       and ($4 = '' or sector = $4)
       and (
         $5 = ''
         or ($5 = 'open' and stage not in ('out_of_mandate', 'closed_resolved', 'closed_mediated'))
         or ($5 = 'closed' and stage in ('out_of_mandate', 'closed_resolved', 'closed_mediated'))
         or ($5 = 'due_today' and stage in ('with_respondent', 'reminder_sent') and deadline_on = $6::date)
         or ($5 = 'overdue' and stage in ('with_respondent', 'reminder_sent') and deadline_on < $6::date)
       )`;
  const params = [q === "" ? "" : "search", like, stage, sector, clock, today];
  const counted = await sql<{ total: string }>(`select count(*)::text as total from cases ${where}`, params);
  const total = Number(counted[0]?.total ?? 0);
  const pageSize = CASE_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const rows = await sql<Record<string, unknown>>(
    `select ${CASE_COLUMNS} from cases
     ${where}
     order by updated_at desc, id desc
     limit $7 offset $8`,
    [...params, pageSize, (safePage - 1) * pageSize],
  );
  return { files: rows.map(mapCase), total, page: safePage, pageSize };
}

export type Activity = {
  id: string;
  caseId: string;
  ref: string;
  action: string;
  occurredOn: string;
  note: string;
};

export async function dashboard(today = todayInLagos()): Promise<{
  overdue: CaseFile[];
  dueToday: CaseFile[];
  upcoming: CaseFile[];
  overdueCount: number;
  dueTodayCount: number;
  upcomingCount: number;
  openCount: number;
  sampleCount: number;
  recent: Activity[];
}> {
  const clockWhere = `stage in ('with_respondent', 'reminder_sent') and deadline_on is not null`;
  const [overdueRows, dueRows, upcomingRows, counts, recentRows] = await Promise.all([
    sql<Record<string, unknown>>(
      `select ${CASE_COLUMNS} from cases where ${clockWhere} and deadline_on < $1::date order by deadline_on, ref limit 50`,
      [today],
    ),
    sql<Record<string, unknown>>(
      `select ${CASE_COLUMNS} from cases where ${clockWhere} and deadline_on = $1::date order by ref limit 50`,
      [today],
    ),
    sql<Record<string, unknown>>(
      `select ${CASE_COLUMNS} from cases where ${clockWhere} and deadline_on > $1::date and deadline_on <= ($1::date + 3) order by deadline_on, ref limit 50`,
      [today],
    ),
    sql<{ open_count: string; sample_count: string; overdue_count: string; due_count: string; upcoming_count: string }>(
      `select
         count(*) filter (where stage not in ('out_of_mandate', 'closed_resolved', 'closed_mediated'))::text as open_count,
         count(*) filter (where is_sample)::text as sample_count,
         count(*) filter (where ${clockWhere} and deadline_on < $1::date)::text as overdue_count,
         count(*) filter (where ${clockWhere} and deadline_on = $1::date)::text as due_count,
         count(*) filter (where ${clockWhere} and deadline_on > $1::date and deadline_on <= ($1::date + 3))::text as upcoming_count
       from cases`,
      [today],
    ),
    sql<Record<string, unknown>>(
      `select e.id, e.action, e.note, e.occurred_on, c.ref, c.id as case_id
       from case_events e
       join cases c on c.id = e.case_id
       order by e.id desc
       limit 8`,
    ),
  ]);
  return {
    overdue: overdueRows.map(mapCase),
    dueToday: dueRows.map(mapCase),
    upcoming: upcomingRows.map(mapCase),
    overdueCount: Number(counts[0]?.overdue_count ?? 0),
    dueTodayCount: Number(counts[0]?.due_count ?? 0),
    upcomingCount: Number(counts[0]?.upcoming_count ?? 0),
    openCount: Number(counts[0]?.open_count ?? 0),
    sampleCount: Number(counts[0]?.sample_count ?? 0),
    recent: recentRows.map((row) => ({
      id: textCell(row.id),
      caseId: textCell(row.case_id),
      ref: textCell(row.ref),
      action: textCell(row.action),
      occurredOn: dateCell(row.occurred_on) ?? "",
      note: textCell(row.note),
    })),
  };
}

async function writeTransition(
  query: Query,
  file: CaseFile,
  officer: Officer,
  decision: TransitionSuccess,
  action: ActionId,
  actionDate: string,
  note: string,
  channel: string | null,
): Promise<void> {
  await query(
    `update cases set
       stage = $2,
       deadline_on = $3,
       deadline_kind = $4,
       deadline_mode = $5,
       closed_at = case when $6::boolean then coalesce(closed_at, now()) else closed_at end,
       updated_at = now()
     where id = $1`,
    [
      file.id,
      decision.stage,
      decision.deadlineOn,
      decision.deadlineKind,
      decision.deadlineMode,
      decision.closed,
    ],
  );
  await query(
    `insert into case_events (case_id, action, from_stage, to_stage, note, channel, occurred_on, actor_email)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [file.id, action, file.stage, decision.stage, note, channel, actionDate, officer.email],
  );
}

export async function applyAction(
  caseId: string,
  officer: Officer,
  raw: { action: string; actionDate: string; channel: string | null; reason: string },
  today = todayInLagos(),
): Promise<{ ok: true; stage: Stage; templateId: string | null } | { ok: false; error: string }> {
  if (!isActionId(raw.action)) return { ok: false, error: "That step is not one this desk uses." };
  const action = raw.action;
  try {
    return await withTransaction(async (query) => {
      const rows = await query(`select ${CASE_COLUMNS} from cases where id = $1 for update`, [caseId]);
      if (!rows[0]) return { ok: false as const, error: "That case was not found." };
      const file = mapCase(rows[0]);
      const settings = await loadSettings(query);
      const holidays = await holidayDates(query);
      const decision = transition({
        stage: file.stage,
        action,
        actionDate: raw.actionDate,
        today,
        receivedOn: file.receivedOn,
        respondentDueOn: file.deadlineKind === "respondent_reply" ? file.deadlineOn : null,
        reminderDueOn: file.deadlineKind === "reminder_reply" ? file.deadlineOn : null,
        respondentEmail: file.respondentEmail,
        channel: raw.channel,
        reason: raw.reason,
        deadlineMode: settings.deadlineMode,
        holidays,
      });
      // guard: guardPersist — a refused step writes nothing.
      if (!decision.ok) return decision;
      const channel =
        raw.channel === "email" || raw.channel === "letter" || raw.channel === "portal" || raw.channel === "internal"
          ? raw.channel
          : null;
      await writeTransition(query, file, officer, decision, action, raw.actionDate, raw.reason.trim().slice(0, 4000), channel);
      return { ok: true as const, stage: decision.stage, templateId: ACTION_META[action].templateId };
    });
  } catch {
    return { ok: false, error: "That step could not be saved. The file was left as it was." };
  }
}

export async function addNote(
  caseId: string,
  officer: Officer,
  raw: { note: string; actionDate: string },
  today = todayInLagos(),
): Promise<{ ok: true } | { ok: false; error: string }> {
  const note = raw.note.trim();
  if (note.length < 2) return { ok: false, error: "Write the note before saving it." };
  if (note.length > 4000) return { ok: false, error: "That note is too long." };
  if (!isIsoDate(raw.actionDate)) return { ok: false, error: "Enter the date as a real calendar day." };
  if (raw.actionDate > today) return { ok: false, error: "You cannot log a future date." };
  try {
    return await withTransaction(async (query) => {
      const rows = await query("select id, stage, received_on from cases where id = $1 for update", [caseId]);
      if (!rows[0]) return { ok: false as const, error: "That case was not found." };
      const receivedOn = dateCell(rows[0].received_on) ?? "";
      if (raw.actionDate < receivedOn) return { ok: false as const, error: "That date is before the complaint was received." };
      const stage = textCell(rows[0].stage);
      await query(
        `insert into case_events (case_id, action, from_stage, to_stage, note, channel, occurred_on, actor_email)
         values ($1, 'note', $2, $2, $3, null, $4, $5)`,
        [caseId, stage, note, raw.actionDate, officer.email],
      );
      await query("update cases set updated_at = now() where id = $1", [caseId]);
      return { ok: true as const };
    });
  } catch {
    return { ok: false, error: "The note could not be saved. Try again." };
  }
}

export async function clearSampleCases(): Promise<{ ok: true; removed: number } | { ok: false; error: string }> {
  try {
    return await withTransaction(async (query) => {
      const rows = await query("delete from cases where is_sample = true returning id");
      await query(
        `insert into settings (key, value) values ('samples_loaded', 'cleared')
         on conflict (key) do update set value = 'cleared'`,
      );
      return { ok: true as const, removed: rows.length };
    });
  } catch {
    return { ok: false, error: "The sample files could not be removed. Try again." };
  }
}
