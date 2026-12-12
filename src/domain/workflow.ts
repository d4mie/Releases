import { addDays, clockHasMatured, REMINDER_DAYS, RESPONDENT_DAYS, type DeadlineMode } from "./deadlines";
import { compareIso, isIsoDate } from "./dates";

export const STAGES = [
  "received",
  "out_of_mandate",
  "acknowledged",
  "with_respondent",
  "reminder_sent",
  "pending_confirmation",
  "awaiting_complainant",
  "awaiting_respondent_final",
  "mediation",
  "with_legal",
  "closed_resolved",
  "closed_mediated",
] as const;

export type Stage = (typeof STAGES)[number];

export const TERMINAL_STAGES: readonly Stage[] = ["out_of_mandate", "closed_resolved", "closed_mediated"];

export function isTerminal(stage: Stage): boolean {
  return (TERMINAL_STAGES as readonly string[]).includes(stage);
}

export function isOpen(stage: Stage): boolean {
  return !isTerminal(stage);
}

export const ACTIONS = [
  "close_out_of_mandate",
  "send_acknowledgement",
  "send_to_respondent",
  "respondent_will_resolve",
  "respondent_disputes",
  "send_reminder",
  "refer_to_legal",
  "complainant_satisfied",
  "resolution_unsatisfactory",
  "record_complainant_reply",
  "agreement_reached",
  "schedule_mediation",
  "resolved_at_mediation",
  "mediation_failed_refer_legal",
  "close_legal_file",
] as const;

export type ActionId = (typeof ACTIONS)[number];

export type DispatchChannel = "email" | "letter";

const EDGES: Record<Stage, Partial<Record<ActionId, Stage>>> = {
  received: {
    close_out_of_mandate: "out_of_mandate",
    send_acknowledgement: "acknowledged",
  },
  out_of_mandate: {},
  acknowledged: {
    send_to_respondent: "with_respondent",
  },
  with_respondent: {
    respondent_will_resolve: "pending_confirmation",
    respondent_disputes: "awaiting_complainant",
    send_reminder: "reminder_sent",
  },
  reminder_sent: {
    respondent_will_resolve: "pending_confirmation",
    respondent_disputes: "awaiting_complainant",
    refer_to_legal: "with_legal",
  },
  pending_confirmation: {
    complainant_satisfied: "closed_resolved",
    resolution_unsatisfactory: "awaiting_respondent_final",
  },
  awaiting_complainant: {
    record_complainant_reply: "awaiting_respondent_final",
  },
  awaiting_respondent_final: {
    agreement_reached: "closed_resolved",
    respondent_will_resolve: "pending_confirmation",
    schedule_mediation: "mediation",
  },
  mediation: {
    resolved_at_mediation: "closed_mediated",
    mediation_failed_refer_legal: "with_legal",
  },
  with_legal: {
    close_legal_file: "closed_resolved",
  },
  closed_resolved: {},
  closed_mediated: {},
};

export type TransitionInput = {
  stage: Stage;
  action: ActionId;
  actionDate: string;
  today: string;
  receivedOn: string;
  respondentDueOn: string | null;
  reminderDueOn: string | null;
  respondentEmail: string;
  channel: string | null;
  reason: string;
  deadlineMode: DeadlineMode;
  holidays: ReadonlySet<string>;
};

export type TransitionSuccess = {
  ok: true;
  stage: Stage;
  deadlineOn: string | null;
  deadlineKind: "respondent_reply" | "reminder_reply" | null;
  deadlineMode: DeadlineMode | null;
  closed: boolean;
};

export type TransitionFailure = { ok: false; error: string };

export type TransitionResult = TransitionSuccess | TransitionFailure;

export function isActionId(value: string): value is ActionId {
  return (ACTIONS as readonly string[]).includes(value);
}

export function isStage(value: string): value is Stage {
  return (STAGES as readonly string[]).includes(value);
}

export function actionsFor(stage: Stage): ActionId[] {
  return Object.keys(EDGES[stage]) as ActionId[];
}

function fail(error: string): TransitionFailure {
  return { ok: false, error };
}

/** guard: guardActionDate — the logged date must be a real day, not before receipt, and not in the future. */
export function guardActionDate(input: TransitionInput): TransitionFailure | null {
  if (!isIsoDate(input.actionDate) || !isIsoDate(input.today) || !isIsoDate(input.receivedOn)) {
    return fail("Enter the date as a real calendar day.");
  }
  if (compareIso(input.actionDate, input.receivedOn) < 0) {
    return fail("That date is before the complaint was received.");
  }
  if (compareIso(input.actionDate, input.today) > 0) {
    return fail("You cannot log a future date.");
  }
  return null;
}

/** guard: guardAllowedAction — only the edges for this stage may run. */
export function guardAllowedAction(input: TransitionInput): TransitionFailure | null {
  const next = EDGES[input.stage][input.action];
  if (!next) {
    if (isTerminal(input.stage)) {
      return fail("This file is closed. Reopen it only by adding a note, not by moving the stage.");
    }
    return fail("That step does not follow from where this file is.");
  }
  return null;
}

/** guard: guardMandateReason — closing as outside mandate needs a written reason. */
export function guardMandateReason(input: TransitionInput): TransitionFailure | null {
  if (input.action !== "close_out_of_mandate") return null;
  if (input.reason.trim().length < 8) {
    return fail("Write a short reason for closing or redirecting this complaint.");
  }
  return null;
}

/** guard: guardDispatchChannel — email needs an address; otherwise it has to be a physical letter. */
export function guardDispatchChannel(input: TransitionInput): TransitionFailure | null {
  if (input.action !== "send_to_respondent" && input.action !== "send_reminder") return null;
  if (input.channel !== "email" && input.channel !== "letter") {
    return fail("Choose email or a physical letter.");
  }
  if (input.channel === "email" && input.respondentEmail.trim() === "") {
    return fail("This respondent has no email address. Send a physical letter instead.");
  }
  return null;
}

/** guard: guardReminderClock — the 7-day respondent clock must have reached its due date. */
export function guardReminderClock(input: TransitionInput): TransitionFailure | null {
  if (input.action !== "send_reminder") return null;
  if (!input.respondentDueOn || !isIsoDate(input.respondentDueOn)) {
    return fail("There is no 7-day deadline on this file.");
  }
  if (!clockHasMatured(input.respondentDueOn, input.actionDate)) {
    return fail(
      `The respondent still has until ${input.respondentDueOn}. A reminder can be logged from that date.`,
    );
  }
  return null;
}

/** guard: guardLegalClock — referral for a summons waits until the extra 5 days have run. */
export function guardLegalClock(input: TransitionInput): TransitionFailure | null {
  if (input.action !== "refer_to_legal") return null;
  if (!input.reminderDueOn || !isIsoDate(input.reminderDueOn)) {
    return fail("There is no 5-day reminder deadline on this file.");
  }
  if (!clockHasMatured(input.reminderDueOn, input.actionDate)) {
    return fail(
      `The extra 5 days run until ${input.reminderDueOn}. Referral to Legal can be logged from that date.`,
    );
  }
  return null;
}

export function refusal(input: TransitionInput): string | null {
  return (
    guardActionDate(input)?.error ??
    guardAllowedAction(input)?.error ??
    guardMandateReason(input)?.error ??
    guardDispatchChannel(input)?.error ??
    guardReminderClock(input)?.error ??
    guardLegalClock(input)?.error ??
    null
  );
}

function applyEffects(input: TransitionInput): TransitionSuccess {
  const next = EDGES[input.stage][input.action];
  if (!next) throw new Error(`guardAllowedAction was bypassed for ${input.stage} + ${input.action}`);
  let deadlineOn: string | null = null;
  let deadlineKind: TransitionSuccess["deadlineKind"] = null;
  let deadlineMode: DeadlineMode | null = null;
  if (input.action === "send_to_respondent") {
    deadlineOn = addDays(input.actionDate, RESPONDENT_DAYS, input.deadlineMode, input.holidays);
    deadlineKind = "respondent_reply";
    deadlineMode = input.deadlineMode;
  } else if (input.action === "send_reminder") {
    deadlineOn = addDays(input.actionDate, REMINDER_DAYS, input.deadlineMode, input.holidays);
    deadlineKind = "reminder_reply";
    deadlineMode = input.deadlineMode;
  }
  return {
    ok: true,
    stage: next,
    deadlineOn,
    deadlineKind,
    deadlineMode,
    closed: isTerminal(next),
  };
}

/**
 * Decide the next stage. Does not modify `input`.
 * On failure nothing about the file should be written.
 */
export function transition(input: TransitionInput): TransitionResult {
  const error = refusal(input);
  if (error) return { ok: false, error };
  return applyEffects(input);
}
