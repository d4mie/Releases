export type TemplateAudience = "complainant" | "respondent" | "either" | "internal";

export type TemplateSeed = {
  id: string;
  name: string;
  description: string;
  audience: TemplateAudience;
  subject: string;
  body: string;
};

const BANNER =
  "[PLACEHOLDER — starter wording for you to adapt. This is not an official FCCPC template. Edit it, save it, and remove this line before you send a real letter.]";

const CLOSE = `Yours faithfully,

{{officer_name}}
{{officer_title}}
{{office_name}}
{{office_address}}
Tel: {{office_phone}}
Email: {{office_email}}`;

export const TEMPLATE_SEEDS: readonly TemplateSeed[] = [
  {
    id: "acknowledgement",
    name: "Acknowledgement to the complainant",
    description: "Sent on the portal when a complaint is accepted for handling.",
    audience: "complainant",
    subject: "Acknowledgement of complaint {{case_ref}}",
    body: `${BANNER}

Our Ref: {{case_ref}}
Date: {{today}}

Dear {{complainant_name}},

ACKNOWLEDGEMENT OF COMPLAINT

The Consumer Complaints Desk acknowledges receipt of your complaint against {{respondent_name}}, received on {{received_on}}.

The complaint has been registered under reference {{case_ref}}. A first look has been taken at whether the matter falls within the mandate of the Federal Competition and Consumer Protection Commission and whether a consumer right under the Federal Competition and Consumer Protection Act 2018 appears to have been infringed.

The complaint will now be sent to {{respondent_name}} for a response. Please quote {{case_ref}} in every message about this matter.

${CLOSE}`,
  },
  {
    id: "outside_mandate",
    name: "Outside mandate — redirect",
    description: "When the preliminary assessment is that the Commission should not take the complaint.",
    audience: "complainant",
    subject: "Your complaint {{case_ref}}",
    body: `${BANNER}

Our Ref: {{case_ref}}
Date: {{today}}

Dear {{complainant_name}},

YOUR COMPLAINT AGAINST {{respondent_name}}

Your complaint, received on {{received_on}} and registered as {{case_ref}}, has been considered at a preliminary stage.

On the information provided, the matter does not appear to fall within the consumer-protection mandate of the Commission, or a consumer right under the Federal Competition and Consumer Protection Act 2018 does not appear to have been infringed.

The desk's reason is: {{closure_reason}}

You may take the matter to the body that deals with disputes of that kind. This letter is not a judgment of a court, and it does not stop you from providing further facts if you believe the matter does belong with the Commission.

${CLOSE}`,
  },
  {
    id: "complaint_to_respondent",
    name: "Complaint to the respondent",
    description: "Email or physical letter that starts the 7-day clock.",
    audience: "respondent",
    subject: "Complaint {{case_ref}} by {{complainant_name}}",
    body: `${BANNER}

Our Ref: {{case_ref}}
Date: {{today}}

The Managing Director / Chief Executive
{{respondent_name}}
{{respondent_address}}

Dear Sir/Madam,

COMPLAINT BY {{complainant_name}}
Sector: {{sector}}

The Commission has received a complaint from {{complainant_name}} against {{respondent_name}}. The complaint, as registered by the desk, is as follows:

{{complaint_summary}}

You are requested to respond within seven (7) days of the date of this letter, and in any event not later than {{deadline}}. Your response should say whether you will resolve the matter, whether you have already resolved it, or whether you dispute it, and should attach any document you rely on.

Where no response is received within that time, a reminder will be issued giving five (5) further days. If there is still no response, the file may be referred to the Legal unit for a summons.

Please send the response to {{office_email}} and quote {{case_ref}}. This letter was prepared for dispatch by {{channel}}.

${CLOSE}`,
  },
  {
    id: "reminder",
    name: "Reminder — five further days",
    description: "Sent when the respondent has not answered within 7 days.",
    audience: "respondent",
    subject: "Reminder: complaint {{case_ref}} — 5 days to respond",
    body: `${BANNER}

Our Ref: {{case_ref}}
Date: {{today}}

The Managing Director / Chief Executive
{{respondent_name}}
{{respondent_address}}

Dear Sir/Madam,

REMINDER — RESPONSE STILL OUTSTANDING
Complaint by {{complainant_name}}

Our letter of {{sent_to_respondent_date}} asked {{respondent_name}} to respond to complaint {{case_ref}} within seven days. No response has been received.

You are now given five (5) further days, ending on {{deadline}}, to respond. State whether you will resolve the complaint, whether you have resolved it, or whether you dispute it.

If no response is received by {{deadline}}, the file will be referred to the Legal unit for a summons. Please quote {{case_ref}} and write to {{office_email}}.

The complaint, in brief, is:

{{complaint_summary}}

${CLOSE}`,
  },
  {
    id: "forward_to_complainant",
    name: "Forward the respondent's reply",
    description: "Portal message asking the complainant to confirm a resolution, or to answer a dispute.",
    audience: "complainant",
    subject: "Response of {{respondent_name}} on {{case_ref}}",
    body: `${BANNER}

Our Ref: {{case_ref}}
Date: {{today}}

Dear {{complainant_name}},

RESPONSE FROM {{respondent_name}}

{{respondent_name}} has replied to your complaint {{case_ref}}. The reply, as forwarded by the desk, is set out below.

{{respondent_reply}}

Please tell the desk whether this resolves the complaint to your satisfaction. If it does not, or if the company disputes the complaint, send your own response and quote {{case_ref}}. Your response will be sent to the company for a final reply.

${CLOSE}`,
  },
  {
    id: "final_response_request",
    name: "Request the respondent's final response",
    description: "Sends the complainant's position back to the company.",
    audience: "respondent",
    subject: "Final response requested — {{case_ref}}",
    body: `${BANNER}

Our Ref: {{case_ref}}
Date: {{today}}

The Managing Director / Chief Executive
{{respondent_name}}
{{respondent_address}}

Dear Sir/Madam,

COMPLAINANT'S RESPONSE — FINAL REPLY REQUESTED
{{complainant_name}} / {{case_ref}}

The complainant has responded to your position on this complaint. That response is set out below.

{{complainant_reply}}

You are asked to give a final response, quoting {{case_ref}}, and to send it to {{office_email}}. If the parties still do not agree, the Commission may invite both sides to a mediation meeting.

${CLOSE}`,
  },
  {
    id: "legal_referral",
    name: "Referral memo to Legal",
    description: "Internal note asking Legal to issue a summons. Not for the parties.",
    audience: "internal",
    subject: "Referral for summons — {{case_ref}}",
    body: `${BANNER}

INTERNAL MEMO

To: Legal Unit
From: {{officer_name}}, {{officer_title}}
Through: {{office_name}}
Date: {{today}}
Ref: {{case_ref}}

REFERRAL FOR A SUMMONS

Complainant: {{complainant_name}}
Respondent: {{respondent_name}}
Address: {{respondent_address}}
Email: {{respondent_email}}
Sector: {{sector}}

The complaint was received on {{received_on}} and acknowledged on {{acknowledgement_date}}. It was sent to the respondent on {{sent_to_respondent_date}}. A reminder was sent on {{reminder_date}}, giving five further days, to {{deadline}}.

No satisfactory response has been received. The file is referred for a summons.

Summary of the complaint:

{{complaint_summary}}

{{officer_name}}
{{officer_title}}`,
  },
  {
    id: "mediation_invitation",
    name: "Mediation invitation",
    description: "One letter, generated once for each party. Choose the recipient on the draft.",
    audience: "either",
    subject: "Mediation meeting — {{case_ref}}",
    body: `${BANNER}

Our Ref: {{case_ref}}
Date: {{today}}

Dear {{recipient_name}},

INVITATION TO MEDIATION
{{complainant_name}} and {{respondent_name}}

The parties have not agreed a resolution of complaint {{case_ref}}. The Commission will bring both sides to a mediation meeting and invites you, as the {{recipient_role}}, to attend.

The other party is {{other_party_name}}.

Proposed date: {{meeting_date}}
Place: {{meeting_place}}

Please confirm that you will attend. If that date is impossible, say so promptly and propose a near date. Quote {{case_ref}} in your reply to {{office_email}}.

A short reminder of the complaint:

{{complaint_summary}}

${CLOSE}`,
  },
  {
    id: "closure",
    name: "Closure notice",
    description: "Tells the complainant the desk file is closed.",
    audience: "complainant",
    subject: "Complaint {{case_ref}} is closed",
    body: `${BANNER}

Our Ref: {{case_ref}}
Date: {{today}}

Dear {{complainant_name}},

CLOSURE OF COMPLAINT {{case_ref}}

This complaint against {{respondent_name}} is closed on the desk's record.

{{closure_reason}}

If that is not your understanding of the outcome, write to the desk within fourteen (14) days of this notice and quote {{case_ref}}.

Thank you for your patience.

${CLOSE}`,
  },
];

export function templateSeed(id: string): TemplateSeed | undefined {
  return TEMPLATE_SEEDS.find((template) => template.id === id);
}
