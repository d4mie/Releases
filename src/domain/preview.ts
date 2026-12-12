import type { DeadlineMode } from "./deadlines";
import { ACTION_META, type ActionMeta } from "./labels";
import { actionsFor, transition, type ActionId, type Stage } from "./workflow";

export type ActionChoice = ActionMeta & {
  action: ActionId;
  enabled: boolean;
  disabledReason: string | null;
};

export function previewActions(
  file: {
    stage: Stage;
    receivedOn: string;
    respondentEmail: string;
    deadlineOn: string | null;
    deadlineKind: "respondent_reply" | "reminder_reply" | null;
  },
  today: string,
  deadlineMode: DeadlineMode,
  holidays: ReadonlySet<string>,
): ActionChoice[] {
  return actionsFor(file.stage).map((action) => {
    const meta = ACTION_META[action];
    const channel = meta.needsChannel ? (file.respondentEmail.trim() ? "email" : "letter") : null;
    const result = transition({
      stage: file.stage,
      action,
      actionDate: today,
      today,
      receivedOn: file.receivedOn,
      respondentDueOn: file.deadlineKind === "respondent_reply" ? file.deadlineOn : null,
      reminderDueOn: file.deadlineKind === "reminder_reply" ? file.deadlineOn : null,
      respondentEmail: file.respondentEmail,
      channel,
      reason: "Preview reason long enough.",
      deadlineMode,
      holidays,
    });
    return {
      action,
      ...meta,
      enabled: result.ok,
      disabledReason: result.ok ? null : result.error,
    };
  });
}
