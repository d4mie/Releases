import { describe, expect, it } from "vitest";
import { addDays } from "./deadlines";
import {
  type ActionId,
  type Stage,
  type TransitionInput,
  transition,
} from "./workflow";

const holidays = new Set(["2026-12-25", "2026-12-26"]);

function input(overrides: Partial<TransitionInput> & Pick<TransitionInput, "stage" | "action">): TransitionInput {
  return {
    actionDate: "2026-12-12",
    today: "2026-12-12",
    receivedOn: "2026-12-01",
    respondentDueOn: null,
    reminderDueOn: null,
    respondentEmail: "desk@example-retail.test",
    channel: null,
    reason: "",
    deadlineMode: "calendar",
    holidays,
    ...overrides,
  };
}

function walk(start: Stage, steps: Array<Partial<TransitionInput> & { action: ActionId }>): Stage {
  let stage = start;
  let respondentDueOn: string | null = null;
  let reminderDueOn: string | null = null;
  for (const step of steps) {
    const result = transition(
      input({
        stage,
        respondentDueOn,
        reminderDueOn,
        ...step,
      }),
    );
    expect(result.ok, !result.ok ? result.error : step.action).toBe(true);
    if (!result.ok) throw new Error(result.error);
    stage = result.stage;
    if (result.deadlineKind === "respondent_reply") respondentDueOn = result.deadlineOn;
    if (result.deadlineKind === "reminder_reply") reminderDueOn = result.deadlineOn;
    if (result.deadlineOn === null) {
      if (stage !== "with_respondent") respondentDueOn = stage === "reminder_sent" ? respondentDueOn : null;
    }
  }
  return stage;
}

describe("happy-path branches", () => {
  it("closes a complaint that is outside the mandate", () => {
    const result = transition(
      input({
        stage: "received",
        action: "close_out_of_mandate",
        reason: "This is an employment dispute for the Ministry of Labour.",
      }),
    );
    expect(result).toMatchObject({ ok: true, stage: "out_of_mandate", closed: true, deadlineOn: null });
  });

  it("acknowledges a complaint that is within mandate", () => {
    const result = transition(input({ stage: "received", action: "send_acknowledgement" }));
    expect(result).toMatchObject({ ok: true, stage: "acknowledged", closed: false });
  });

  it("walks the usual settlement: send, respondent will resolve, complainant confirms", () => {
    const stage = walk("received", [
      { action: "send_acknowledgement" },
      { action: "send_to_respondent", channel: "email", actionDate: "2026-12-02" },
      { action: "respondent_will_resolve", actionDate: "2026-12-04" },
      { action: "complainant_satisfied", actionDate: "2026-12-06" },
    ]);
    expect(stage).toBe("closed_resolved");
  });

  it("walks a dispute through a final response into mediation and a settlement", () => {
    const stage = walk("acknowledged", [
      { action: "send_to_respondent", channel: "letter", actionDate: "2026-12-02" },
      { action: "respondent_disputes", actionDate: "2026-12-05" },
      { action: "record_complainant_reply", actionDate: "2026-12-08" },
      { action: "schedule_mediation", actionDate: "2026-12-10" },
      { action: "resolved_at_mediation", actionDate: "2026-12-12" },
    ]);
    expect(stage).toBe("closed_mediated");
  });

  it("sends an unsatisfactory confirmation back for a final response, then closes on agreement", () => {
    const stage = walk("with_respondent", [
      { action: "respondent_will_resolve" },
      { action: "resolution_unsatisfactory" },
      { action: "agreement_reached" },
    ]);
    expect(stage).toBe("closed_resolved");
  });

  it("lets a late offer of resolution return to the complainant for confirmation", () => {
    const stage = walk("awaiting_respondent_final", [
      { action: "respondent_will_resolve" },
      { action: "complainant_satisfied" },
    ]);
    expect(stage).toBe("closed_resolved");
  });

  it("walks silence through the reminder and a referral to Legal, then closes the desk file", () => {
    const stage = walk("with_respondent", [
      {
        action: "send_reminder",
        channel: "letter",
        actionDate: "2026-12-10",
        respondentDueOn: "2026-12-09",
      },
      {
        action: "refer_to_legal",
        actionDate: "2026-12-16",
        today: "2026-12-16",
        reminderDueOn: "2026-12-15",
      },
      { action: "close_legal_file", actionDate: "2026-12-20", today: "2026-12-20" },
    ]);
    expect(stage).toBe("closed_resolved");
  });

  it("refers a failed mediation to Legal", () => {
    const result = transition(input({ stage: "mediation", action: "mediation_failed_refer_legal" }));
    expect(result).toMatchObject({ ok: true, stage: "with_legal", closed: false });
  });

  it("accepts a physical letter when the respondent has no email", () => {
    const result = transition(
      input({
        stage: "acknowledged",
        action: "send_to_respondent",
        channel: "letter",
        respondentEmail: "",
        actionDate: "2026-12-02",
      }),
    );
    expect(result.ok).toBe(true);
  });
});

describe("guard: guardAllowedAction", () => {
  it("refuses a legal referral straight from a new complaint", () => {
    const result = transition(input({ stage: "received", action: "refer_to_legal" }));
    expect(result).toEqual({
      ok: false,
      error: "That step does not follow from where this file is.",
    });
  });

  it("refuses a reminder before the complaint has been sent", () => {
    const result = transition(input({ stage: "acknowledged", action: "send_reminder", channel: "email" }));
    expect(result.ok).toBe(false);
  });

  it("refuses a stage change on a closed file", () => {
    const result = transition(input({ stage: "closed_resolved", action: "send_acknowledgement" }));
    expect(result).toEqual({
      ok: false,
      error: "This file is closed. Reopen it only by adding a note, not by moving the stage.",
    });
  });
});

describe("guard: guardReminderClock", () => {
  it("refuses a reminder while the 7 days are still running", () => {
    const result = transition(
      input({
        stage: "with_respondent",
        action: "send_reminder",
        channel: "email",
        actionDate: "2026-12-08",
        respondentDueOn: "2026-12-09",
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("2026-12-09");
  });

  it("allows the reminder on the due date", () => {
    const result = transition(
      input({
        stage: "with_respondent",
        action: "send_reminder",
        channel: "email",
        actionDate: "2026-12-09",
        respondentDueOn: "2026-12-09",
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("refuses a reminder when the 7-day deadline was never logged", () => {
    const result = transition(
      input({
        stage: "with_respondent",
        action: "send_reminder",
        channel: "email",
        respondentDueOn: null,
      }),
    );
    expect(result).toEqual({ ok: false, error: "There is no 7-day deadline on this file." });
  });
});

describe("guard: guardLegalClock", () => {
  it("refuses a legal referral while the extra 5 days are still running", () => {
    const result = transition(
      input({
        stage: "reminder_sent",
        action: "refer_to_legal",
        actionDate: "2026-12-14",
        today: "2026-12-16",
        reminderDueOn: "2026-12-15",
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("2026-12-15");
  });

  it("allows the referral on the due date and flags the file for Legal", () => {
    const result = transition(
      input({
        stage: "reminder_sent",
        action: "refer_to_legal",
        actionDate: "2026-12-15",
        today: "2026-12-15",
        reminderDueOn: "2026-12-15",
      }),
    );
    expect(result).toMatchObject({ ok: true, stage: "with_legal", deadlineOn: null });
  });
});

describe("guard: guardMandateReason", () => {
  it("refuses an outside-mandate closure with no reason", () => {
    const result = transition(input({ stage: "received", action: "close_out_of_mandate", reason: "   " }));
    expect(result).toEqual({
      ok: false,
      error: "Write a short reason for closing or redirecting this complaint.",
    });
  });

  it("refuses a reason that is too thin to explain the redirect", () => {
    const result = transition(input({ stage: "received", action: "close_out_of_mandate", reason: "no" }));
    expect(result.ok).toBe(false);
  });
});

describe("guard: guardDispatchChannel", () => {
  it("refuses email when the respondent has no email address", () => {
    const result = transition(
      input({
        stage: "acknowledged",
        action: "send_to_respondent",
        channel: "email",
        respondentEmail: "  ",
      }),
    );
    expect(result).toEqual({
      ok: false,
      error: "This respondent has no email address. Send a physical letter instead.",
    });
  });

  it("refuses a dispatch with no channel at all", () => {
    const result = transition(
      input({ stage: "acknowledged", action: "send_to_respondent", channel: null }),
    );
    expect(result).toEqual({ ok: false, error: "Choose email or a physical letter." });
  });

  it("refuses the portal as the way of writing to the company", () => {
    const result = transition(
      input({ stage: "acknowledged", action: "send_to_respondent", channel: "portal" }),
    );
    expect(result.ok).toBe(false);
  });
});

describe("guard: guardActionDate", () => {
  it("refuses a future date", () => {
    const result = transition(
      input({
        stage: "received",
        action: "send_acknowledgement",
        actionDate: "2026-12-20",
        today: "2026-12-12",
      }),
    );
    expect(result).toEqual({ ok: false, error: "You cannot log a future date." });
  });

  it("refuses a date before the complaint was received", () => {
    const result = transition(
      input({
        stage: "received",
        action: "send_acknowledgement",
        actionDate: "2026-11-30",
        receivedOn: "2026-12-01",
        today: "2026-12-12",
      }),
    );
    expect(result).toEqual({ ok: false, error: "That date is before the complaint was received." });
  });

  it("refuses a nonsense date", () => {
    const result = transition(
      input({ stage: "received", action: "send_acknowledgement", actionDate: "2026-02-31" }),
    );
    expect(result).toEqual({ ok: false, error: "Enter the date as a real calendar day." });
  });
});

describe("deadlines are taken from the logged action, and failures change nothing", () => {
  it("starts the 7-day clock from the send date, not the date the complaint arrived", () => {
    const sent = "2026-12-03";
    const result = transition(
      input({
        stage: "acknowledged",
        action: "send_to_respondent",
        channel: "email",
        actionDate: sent,
        receivedOn: "2026-11-01",
        deadlineMode: "calendar",
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      stage: "with_respondent",
      deadlineOn: addDays(sent, 7, "calendar", holidays),
      deadlineKind: "respondent_reply",
      deadlineMode: "calendar",
    });
    expect(result.ok && result.deadlineOn).toBe("2026-12-10");
  });

  it("starts a 5-day working-day clock that skips the weekend and Christmas", () => {
    const result = transition(
      input({
        stage: "with_respondent",
        action: "send_reminder",
        channel: "letter",
        respondentEmail: "",
        actionDate: "2026-12-24",
        today: "2026-12-24",
        respondentDueOn: "2026-12-24",
        deadlineMode: "working",
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      deadlineOn: "2027-01-01",
      deadlineKind: "reminder_reply",
      deadlineMode: "working",
    });
  });

  it("leaves the input untouched when the step is refused", () => {
    const original = input({ stage: "received", action: "refer_to_legal" });
    const snapshot = structuredClone(original);
    const result = transition(original);
    expect(result.ok).toBe(false);
    expect(original).toEqual(snapshot);
  });

  it("leaves the input untouched when the step succeeds", () => {
    const original = input({ stage: "received", action: "send_acknowledgement" });
    const snapshot = structuredClone(original);
    const result = transition(original);
    expect(result.ok).toBe(true);
    expect(original).toEqual(snapshot);
    expect(original.stage).toBe("received");
  });
});
