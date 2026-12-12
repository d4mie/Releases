import { formatIsoDate, parseIsoDate, shiftCalendarDays } from "./dates";

export type Holiday = {
  date: string;
  name: string;
  /** Islamic dates follow a Federal Government announcement. Provisional ones are estimates. */
  provisional: boolean;
};

/**
 * Announced or widely published Nigerian public holidays that are not fixed
 * Gregorian dates and not Easter. Islamic dates are the days the Federal
 * Government declared, or — where marked provisional — a published estimate
 * until the Ministry of Interior gazettes them. Edit them in Settings.
 */
export const ANNOUNCED_HOLIDAYS: readonly Holiday[] = [
  { date: "2025-03-31", name: "Eid-el-Fitr", provisional: false },
  { date: "2025-04-01", name: "Eid-el-Fitr holiday", provisional: false },
  { date: "2025-06-06", name: "Eid-el-Kabir", provisional: false },
  { date: "2025-06-09", name: "Eid-el-Kabir holiday", provisional: false },
  { date: "2025-09-05", name: "Eid-el-Maulud", provisional: false },
  { date: "2026-03-20", name: "Eid-el-Fitr", provisional: false },
  { date: "2026-03-21", name: "Eid-el-Fitr holiday", provisional: false },
  { date: "2026-05-27", name: "Eid-el-Kabir", provisional: false },
  { date: "2026-05-28", name: "Eid-el-Kabir holiday", provisional: false },
  { date: "2026-08-25", name: "Eid-el-Maulud", provisional: false },
  { date: "2027-03-10", name: "Eid-el-Fitr (provisional — edit when gazetted)", provisional: true },
  { date: "2027-03-11", name: "Eid-el-Fitr holiday (provisional — edit when gazetted)", provisional: true },
  { date: "2027-05-17", name: "Eid-el-Kabir (provisional — edit when gazetted)", provisional: true },
  { date: "2027-05-18", name: "Eid-el-Kabir holiday (provisional — edit when gazetted)", provisional: true },
  { date: "2027-08-15", name: "Eid-el-Maulud (provisional — edit when gazetted)", provisional: true },
];

/** Gregorian Easter Sunday, Anonymous algorithm. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return formatIsoDate(parseIsoDate(iso));
}

export function fixedAndEasterHolidays(year: number): Holiday[] {
  const easter = easterSunday(year);
  return [
    { date: `${year}-01-01`, name: "New Year's Day", provisional: false },
    { date: shiftCalendarDays(easter, -2), name: "Good Friday", provisional: false },
    { date: shiftCalendarDays(easter, 1), name: "Easter Monday", provisional: false },
    { date: `${year}-05-01`, name: "Workers' Day", provisional: false },
    { date: `${year}-06-12`, name: "Democracy Day", provisional: false },
    { date: `${year}-10-01`, name: "Independence Day", provisional: false },
    { date: `${year}-12-25`, name: "Christmas Day", provisional: false },
    { date: `${year}-12-26`, name: "Boxing Day", provisional: false },
  ];
}

export function defaultHolidays(fromYear = 2025, toYear = 2028): Holiday[] {
  const byDate = new Map<string, Holiday>();
  for (let year = fromYear; year <= toYear; year += 1) {
    for (const holiday of fixedAndEasterHolidays(year)) byDate.set(holiday.date, holiday);
  }
  for (const holiday of ANNOUNCED_HOLIDAYS) {
    if (holiday.date.slice(0, 4) >= String(fromYear) && holiday.date.slice(0, 4) <= String(toYear)) {
      byDate.set(holiday.date, holiday);
    }
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function holidaySet(holidays: readonly { date: string }[]): Set<string> {
  return new Set(holidays.map((holiday) => holiday.date));
}
