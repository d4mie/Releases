import { describe, expect, it } from "vitest";
import { addDays, deadlineStatus } from "./deadlines";
import { easterSunday } from "./holidays";
import { shiftCalendarDays } from "./dates";

const none = new Set<string>();

describe("calendar clocks", () => {
  it("adds 7 days after the logged date, not counting that date", () => {
    expect(addDays("2026-12-01", 7, "calendar", none)).toBe("2026-12-08");
  });

  it("adds the 5-day reminder clock the same way", () => {
    expect(addDays("2026-12-01", 5, "calendar", none)).toBe("2026-12-06");
  });

  it("keeps a deadline that lands on a weekend or a public holiday", () => {
    const holidays = new Set(["2026-12-25", "2026-12-26"]);
    expect(addDays("2026-12-20", 7, "calendar", holidays)).toBe("2026-12-27");
    expect(addDays("2026-12-04", 1, "calendar", none)).toBe("2026-12-05");
  });

  it("refuses a zero, negative, or fractional day count", () => {
    expect(() => addDays("2026-12-01", 0, "calendar", none)).toThrow(/positive/);
    expect(() => addDays("2026-12-01", -7, "calendar", none)).toThrow(/positive/);
    expect(() => addDays("2026-12-01", 7.5, "calendar", none)).toThrow(/positive/);
  });

  it("refuses a date that is not a real day", () => {
    expect(() => addDays("2026-02-31", 7, "calendar", none)).toThrow(/calendar date/);
  });
});

describe("working-day clocks", () => {
  it("skips Saturday and Sunday", () => {
    expect(addDays("2026-12-11", 1, "working", none)).toBe("2026-12-14");
    expect(addDays("2026-12-11", 7, "working", none)).toBe("2026-12-22");
  });

  it("skips a weekday public holiday", () => {
    const holidays = new Set(["2026-12-25", "2026-12-26"]);
    expect(addDays("2026-12-24", 1, "working", holidays)).toBe("2026-12-28");
  });

  it("skips a holiday that falls in the middle of the clock", () => {
    const holidays = new Set(["2026-12-16"]);
    expect(addDays("2026-12-14", 3, "working", holidays)).toBe("2026-12-18");
  });

  it("does not treat a holiday as skipped when the mode is calendar days", () => {
    const holidays = new Set(["2026-12-16"]);
    expect(addDays("2026-12-14", 3, "calendar", holidays)).toBe("2026-12-17");
  });
});

describe("due, today, and overdue", () => {
  it("treats the deadline date itself as due today, not overdue", () => {
    expect(deadlineStatus("2026-12-12", "2026-12-12")).toBe("due_today");
  });

  it("treats an earlier deadline as overdue", () => {
    expect(deadlineStatus("2026-12-11", "2026-12-12")).toBe("overdue");
  });

  it("treats a later deadline as upcoming", () => {
    expect(deadlineStatus("2026-12-13", "2026-12-12")).toBe("upcoming");
  });

  it("has no status when the file has no clock", () => {
    expect(deadlineStatus(null, "2026-12-12")).toBe("none");
  });
});

describe("Nigerian Easter dates used by the holiday calendar", () => {
  it("matches the 2025 Good Friday and Easter Monday declared by the Federal Government", () => {
    expect(easterSunday(2025)).toBe("2025-04-20");
    expect(shiftCalendarDays(easterSunday(2025), -2)).toBe("2025-04-18");
    expect(shiftCalendarDays(easterSunday(2025), 1)).toBe("2025-04-21");
  });

  it("matches Easter 2026", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(shiftCalendarDays(easterSunday(2026), -2)).toBe("2026-04-03");
    expect(shiftCalendarDays(easterSunday(2026), 1)).toBe("2026-04-06");
  });
});
