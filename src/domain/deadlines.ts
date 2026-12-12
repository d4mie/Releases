import { compareIso, formatIsoDate, isIsoDate, parseIsoDate } from "./dates";

export type DeadlineMode = "calendar" | "working";

export type DeadlineStatus = "none" | "upcoming" | "due_today" | "overdue";

export const RESPONDENT_DAYS = 7;
export const REMINDER_DAYS = 5;

function isWeekend(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

/**
 * Add a positive number of days to a logged action date.
 * The action date itself is not counted: a letter logged on 1 December with
 * a 7-day clock is due on 8 December.
 * Working-day mode skips Saturdays, Sundays, and the supplied holiday dates.
 */
export function addDays(
  start: string,
  days: number,
  mode: DeadlineMode,
  holidays: ReadonlySet<string>,
): string {
  if (!isIsoDate(start)) throw new Error("The start date is not a real calendar date.");
  if (!Number.isInteger(days) || days < 1) throw new Error("Days must be a positive whole number.");
  if (mode === "calendar") {
    const date = parseIsoDate(start);
    date.setUTCDate(date.getUTCDate() + days);
    return formatIsoDate(date);
  }
  const date = parseIsoDate(start);
  let left = days;
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const iso = formatIsoDate(date);
    if (isWeekend(date) || holidays.has(iso)) continue;
    left -= 1;
  }
  return formatIsoDate(date);
}

export function deadlineStatus(deadline: string | null, today: string): DeadlineStatus {
  if (!deadline) return "none";
  const order = compareIso(deadline, today);
  if (order === 0) return "due_today";
  if (order < 0) return "overdue";
  return "upcoming";
}

/** The next step can be logged on the due date itself, and after it. */
export function clockHasMatured(deadline: string | null, actionDate: string): boolean {
  if (!deadline) return false;
  return compareIso(actionDate, deadline) >= 0;
}

export function dayAfter(iso: string): string {
  const date = parseIsoDate(iso);
  date.setUTCDate(date.getUTCDate() + 1);
  return formatIsoDate(date);
}
