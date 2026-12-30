import { STAGES, type Stage } from "@/domain/workflow";
import { todayInLagos } from "@/domain/dates";
import { boolCell, dateCell, sql, textCell } from "./db";
import type { CaseFile } from "./cases";

export type Report = {
  resolved: number;
  pending: number;
  overdue: number;
  byStage: { stage: Stage; count: number }[];
  bySector: { sector: string; count: number }[];
  monthly: { month: string; count: number }[];
};

const CLOSED = `('out_of_mandate', 'closed_resolved', 'closed_mediated')`;

export async function buildReport(today = todayInLagos()): Promise<Report> {
  const [totals, byStage, bySector, monthly] = await Promise.all([
    sql<{ resolved: string; pending: string; overdue: string }>(
      `select
         count(*) filter (where stage in ${CLOSED})::text as resolved,
         count(*) filter (where stage not in ${CLOSED})::text as pending,
         count(*) filter (
           where stage in ('with_respondent', 'reminder_sent') and deadline_on < $1::date
         )::text as overdue
       from cases`,
      [today],
    ),
    sql<{ stage: string; count: string }>("select stage, count(*)::text as count from cases group by stage"),
    sql<{ sector: string; count: string }>(
      "select sector, count(*)::text as count from cases group by sector order by count(*) desc, sector",
    ),
    sql<{ month: string; count: string }>(
      `select to_char(received_on, 'YYYY-MM') as month, count(*)::text as count
       from cases group by 1 order by 1`,
    ),
  ]);
  const stageCounts = new Map(byStage.map((row) => [row.stage, Number(row.count)]));
  return {
    resolved: Number(totals[0]?.resolved ?? 0),
    pending: Number(totals[0]?.pending ?? 0),
    overdue: Number(totals[0]?.overdue ?? 0),
    byStage: STAGES.map((stage) => ({ stage, count: stageCounts.get(stage) ?? 0 })),
    bySector: bySector.map((row) => ({ sector: textCell(row.sector), count: Number(row.count) })),
    monthly: monthly.map((row) => ({ month: textCell(row.month), count: Number(row.count) })),
  };
}

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function casesToCsv(files: CaseFile[]): string {
  const header = [
    "ref",
    "stage",
    "sector",
    "complainant",
    "respondent",
    "received_on",
    "deadline_on",
    "summary",
    "short_summary",
    "sample",
  ];
  const lines = [header.join(",")];
  for (const file of files) {
    lines.push(
      [
        file.ref,
        file.stage,
        file.sector,
        file.complainantName,
        file.respondentName,
        file.receivedOn,
        file.deadlineOn ?? "",
        file.summary,
        file.shortSummary,
        file.isSample ? "yes" : "no",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\n");
}

export async function exportCsv(): Promise<string> {
  const rows = await sql<Record<string, unknown>>(
    `select ref, stage, sector, complainant_name, respondent_name, received_on, deadline_on, summary, short_summary, is_sample
     from cases order by ref limit 20000`,
  );
  const files: CaseFile[] = rows.map((row) => ({
    id: "",
    ref: textCell(row.ref),
    complainantName: textCell(row.complainant_name),
    complainantEmail: "",
    complainantPhone: "",
    complainantAddress: "",
    respondentName: textCell(row.respondent_name),
    respondentEmail: "",
    respondentAddress: "",
    summary: textCell(row.summary),
    shortSummary: textCell(row.short_summary),
    summarySource: "",
    pdfName: null,
    sector: textCell(row.sector),
    stage: textCell(row.stage) as CaseFile["stage"],
    receivedOn: dateCell(row.received_on) ?? "",
    deadlineOn: dateCell(row.deadline_on),
    deadlineKind: null,
    deadlineMode: null,
    isSample: boolCell(row.is_sample),
    closedAt: null,
    updatedAt: "",
  }));
  return casesToCsv(files);
}
