export const MERGE_FIELDS: readonly { key: string; label: string; hint: string }[] = [
  { key: "case_ref", label: "Case reference", hint: "The desk file number" },
  { key: "complainant_name", label: "Complainant name", hint: "Person who complained" },
  { key: "complainant_email", label: "Complainant email", hint: "May be blank" },
  { key: "complainant_phone", label: "Complainant phone", hint: "May be blank" },
  { key: "complainant_address", label: "Complainant address", hint: "May be blank" },
  { key: "respondent_name", label: "Respondent name", hint: "The company" },
  { key: "respondent_email", label: "Respondent email", hint: "Blank if there is none" },
  { key: "respondent_address", label: "Respondent postal address", hint: "For a physical letter" },
  { key: "complaint_summary", label: "Complaint summary", hint: "What the file says happened" },
  { key: "sector", label: "Sector", hint: "Category of the complaint" },
  { key: "today", label: "Today's date", hint: "The date on the letter, in long form" },
  { key: "received_on", label: "Date received", hint: "When the complaint came in" },
  { key: "deadline", label: "Deadline", hint: "The live clock, or the one this draft assumes" },
  { key: "acknowledgement_date", label: "Acknowledgement date", hint: "From the timeline" },
  { key: "sent_to_respondent_date", label: "Date sent to respondent", hint: "From the timeline" },
  { key: "reminder_date", label: "Reminder date", hint: "From the timeline" },
  { key: "officer_name", label: "Your name", hint: "The signed-in officer" },
  { key: "officer_title", label: "Your title", hint: "From your profile" },
  { key: "office_name", label: "Office name", hint: "Letterhead, from Settings" },
  { key: "office_address", label: "Office address", hint: "Letterhead, from Settings" },
  { key: "office_phone", label: "Office phone", hint: "Letterhead, from Settings" },
  { key: "office_email", label: "Office email", hint: "Letterhead, from Settings" },
  { key: "recipient_name", label: "Recipient name", hint: "For a mediation invitation" },
  { key: "recipient_role", label: "Recipient role", hint: "Complainant or Respondent" },
  { key: "other_party_name", label: "Other party", hint: "The person across the table" },
  { key: "respondent_reply", label: "Respondent's reply", hint: "Paste it in when you draft" },
  { key: "complainant_reply", label: "Complainant's reply", hint: "Paste it in when you draft" },
  { key: "closure_reason", label: "Closure or redirect reason", hint: "Why the file is closing" },
  { key: "meeting_date", label: "Mediation date", hint: "Filled in on the draft" },
  { key: "meeting_place", label: "Mediation place", hint: "Filled in on the draft" },
  { key: "channel", label: "How it was sent", hint: "Email, letter, or portal" },
];

const TOKEN = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;

export function mergeTemplate(template: string, values: Record<string, string>): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const text = template.replace(TOKEN, (whole, rawKey: string) => {
    const key = rawKey.toLowerCase();
    const value = values[key];
    if (value == null || value.trim() === "") {
      missing.add(key);
      return "—";
    }
    return value;
  });
  return { text, missing: [...missing] };
}

export function mailtoHref(email: string, subject: string, body: string): { href: string | null; reason: string | null } {
  const to = email.trim();
  if (to === "") return { href: null, reason: "There is no email address for this recipient. Print the letter instead." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { href: null, reason: "That email address does not look usable. Copy the draft instead." };
  }
  const href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  if (href.length > 1800) {
    return { href: null, reason: "This draft is too long for an email link. Copy it into your mail program." };
  }
  return { href, reason: null };
}
