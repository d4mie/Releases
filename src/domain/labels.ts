import type { ActionId, Stage } from "./workflow";

export const STAGE_LABEL: Record<Stage, string> = {
  received: "New — assess mandate",
  out_of_mandate: "Closed — outside mandate",
  acknowledged: "Acknowledged",
  with_respondent: "With the respondent",
  reminder_sent: "Reminder sent",
  pending_confirmation: "Awaiting confirmation",
  awaiting_complainant: "Awaiting complainant",
  awaiting_respondent_final: "Awaiting final response",
  mediation: "Mediation",
  with_legal: "With Legal",
  closed_resolved: "Closed — resolved",
  closed_mediated: "Closed — mediated",
};

export const STAGE_HINT: Record<Stage, string> = {
  received:
    "Decide whether this is within the Commission's mandate and whether a consumer right looks infringed. If it is, acknowledge the complainant. If it is not, close it and redirect.",
  acknowledged: "Send the complaint to the respondent by email, or by physical letter if there is no email. That starts the 7-day clock.",
  with_respondent:
    "Waiting on the respondent. Most files settle here. If they say they will resolve or have resolved, forward that to the complainant. If they dispute it, forward their reply. If the 7 days lapse, send a reminder.",
  reminder_sent:
    "The reminder gave 5 more days. A reply still follows the same two paths. If nothing comes, refer the file to Legal for a summons.",
  pending_confirmation:
    "The respondent's offer or report of resolution is with the complainant. Close the file if they are satisfied. If they are not, ask the respondent for a final response.",
  awaiting_complainant:
    "The respondent's reply is with the complainant. When the complainant answers, send that answer to the respondent for a final response.",
  awaiting_respondent_final:
    "Waiting for the respondent's final word. Agreement closes the file. A fresh offer goes back to the complainant. If they still disagree, invite both sides to mediation.",
  mediation: "A meeting is the next step. Record a resolution, or refer the file to Legal if mediation does not settle it.",
  with_legal: "The desk has referred this file for a summons. You can note progress and close it when Legal's outcome is known.",
  out_of_mandate: "Closed at the preliminary assessment. The reason is on the timeline.",
  closed_resolved: "Closed after a resolution the complainant accepted, or after the legal file was concluded.",
  closed_mediated: "Closed because the parties settled at mediation.",
};

export type ActionMeta = {
  label: string;
  detail: string;
  needsChannel: boolean;
  needsReason: boolean;
  templateId: string | null;
};

export const ACTION_META: Record<ActionId, ActionMeta> = {
  close_out_of_mandate: {
    label: "Outside mandate — close and redirect",
    detail: "Use this when the complaint is not for the Commission, or no consumer right looks infringed.",
    needsChannel: false,
    needsReason: true,
    templateId: "outside_mandate",
  },
  send_acknowledgement: {
    label: "Within mandate — acknowledgement sent",
    detail: "Log this when the acknowledgement has gone to the complainant on the portal.",
    needsChannel: false,
    needsReason: false,
    templateId: "acknowledgement",
  },
  send_to_respondent: {
    label: "Complaint sent to the respondent",
    detail: "Starts the 7-day clock from the date you log.",
    needsChannel: true,
    needsReason: false,
    templateId: "complaint_to_respondent",
  },
  respondent_will_resolve: {
    label: "Respondent will resolve or has resolved",
    detail: "Forward that to the complainant and wait for them to confirm it is satisfactory.",
    needsChannel: false,
    needsReason: false,
    templateId: "forward_to_complainant",
  },
  respondent_disputes: {
    label: "Respondent disputes the complaint",
    detail: "Forward the respondent's reply to the complainant for their response.",
    needsChannel: false,
    needsReason: false,
    templateId: "forward_to_complainant",
  },
  send_reminder: {
    label: "Send reminder — 5 more days",
    detail: "Only after the 7-day clock is due. Starts a new 5-day clock.",
    needsChannel: true,
    needsReason: false,
    templateId: "reminder",
  },
  refer_to_legal: {
    label: "No response — refer to Legal",
    detail: "Only after the extra 5 days are due. The file goes for a summons.",
    needsChannel: false,
    needsReason: false,
    templateId: "legal_referral",
  },
  complainant_satisfied: {
    label: "Complainant satisfied — close",
    detail: "The complainant has confirmed the resolution.",
    needsChannel: false,
    needsReason: false,
    templateId: "closure",
  },
  resolution_unsatisfactory: {
    label: "Resolution unsatisfactory",
    detail: "Ask the respondent for a final response.",
    needsChannel: false,
    needsReason: false,
    templateId: "final_response_request",
  },
  record_complainant_reply: {
    label: "Complainant has replied",
    detail: "Send the complainant's response to the respondent for a final response.",
    needsChannel: false,
    needsReason: false,
    templateId: "final_response_request",
  },
  agreement_reached: {
    label: "Agreement reached — close",
    detail: "The respondent's final response settles the complaint.",
    needsChannel: false,
    needsReason: false,
    templateId: "closure",
  },
  schedule_mediation: {
    label: "No agreement — schedule mediation",
    detail: "Invite both parties to a mediation meeting.",
    needsChannel: false,
    needsReason: false,
    templateId: "mediation_invitation",
  },
  resolved_at_mediation: {
    label: "Resolved at mediation — close",
    detail: "The parties settled in the meeting.",
    needsChannel: false,
    needsReason: false,
    templateId: "closure",
  },
  mediation_failed_refer_legal: {
    label: "Mediation did not settle it — refer to Legal",
    detail: "Hand the file to Legal.",
    needsChannel: false,
    needsReason: false,
    templateId: "legal_referral",
  },
  close_legal_file: {
    label: "Close after the legal outcome",
    detail: "Record that the legal track has ended and close the desk file.",
    needsChannel: false,
    needsReason: false,
    templateId: "closure",
  },
};

export const SECTORS = [
  "Telecommunications",
  "Banking and finance",
  "Electricity",
  "Aviation",
  "E-commerce and retail",
  "Food and beverages",
  "Healthcare",
  "Real estate and housing",
  "Transport",
  "Education",
  "Hospitality",
  "Professional services",
  "Other",
] as const;

export const ACTION_LABEL: Record<string, string> = {
  opened: "File opened",
  note: "Note",
  ...Object.fromEntries(Object.entries(ACTION_META).map(([id, meta]) => [id, meta.label])),
};
