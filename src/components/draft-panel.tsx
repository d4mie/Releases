"use client";

import { useMemo, useState } from "react";
import { addDays, type DeadlineMode } from "@/domain/deadlines";
import { formatLongDate, isIsoDate } from "@/domain/dates";
import { mailtoHref, mergeTemplate } from "@/domain/merge";
import type { TemplateAudience } from "@/domain/templates";
import { Alert, Notice } from "./bits";
import { postJson } from "./post";

type TemplateOption = {
  id: string;
  name: string;
  subject: string;
  body: string;
  audience: TemplateAudience;
  customized: boolean;
};

export function DraftPanel({
  caseId,
  templates,
  base,
  initialTemplate,
  complainantName,
  respondentName,
  complainantEmail,
  respondentEmail,
  today,
  deadlineMode,
  holidays,
}: {
  caseId: string;
  templates: TemplateOption[];
  base: Record<string, string>;
  initialTemplate: string | null;
  complainantName: string;
  respondentName: string;
  complainantEmail: string;
  respondentEmail: string;
  today: string;
  deadlineMode: DeadlineMode;
  holidays: string[];
}) {
  const starting = templates.some((template) => template.id === initialTemplate) ? initialTemplate! : templates[0]?.id ?? "";
  const [templateId, setTemplateId] = useState(starting);
  const [party, setParty] = useState<"complainant" | "respondent">("complainant");
  const [extras, setExtras] = useState({
    respondent_reply: "",
    complainant_reply: "",
    closure_reason: "",
    meeting_date: "",
    meeting_place: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [polished, setPolished] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [letterDate, setLetterDate] = useState(today);

  const template = templates.find((item) => item.id === templateId) ?? templates[0];
  const values = useMemo(() => {
    const recipient = party === "complainant" ? complainantName : respondentName;
    const other = party === "complainant" ? respondentName : complainantName;
    let deadline = base.deadline;
    const dated = isIsoDate(letterDate) ? formatLongDate(letterDate) : base.today;
    if (isIsoDate(letterDate) && (templateId === "complaint_to_respondent" || templateId === "reminder")) {
      const days = templateId === "complaint_to_respondent" ? 7 : 5;
      deadline = formatLongDate(addDays(letterDate, days, deadlineMode, new Set(holidays)));
    }
    return {
      ...base,
      ...extras,
      today: dated,
      deadline,
      recipient_name: recipient,
      recipient_role: party === "complainant" ? "complainant" : "respondent",
      other_party_name: other,
    };
  }, [base, extras, party, complainantName, respondentName, letterDate, templateId, deadlineMode, holidays]);

  if (!template) return <p className="text-sm">No templates are saved yet.</p>;
  const subject = mergeTemplate(template.subject, values);
  const body = mergeTemplate(template.body, values);
  const email =
    template.audience === "respondent"
      ? respondentEmail
      : template.audience === "either"
        ? party === "respondent"
          ? respondentEmail
          : complainantEmail
        : template.audience === "complainant"
          ? complainantEmail
          : "";
  const mailto = template.audience === "internal" ? { href: null, reason: "This is an internal memo. Copy it into the file for Legal." } : mailtoHref(email, subject.text, body.text);

  async function copy(text: string) {
    setError(null);
    setNotice(null);
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Copied. Paste it into the portal or your email.");
    } catch {
      setError("Copy failed. Select the draft and copy it yourself.");
    }
  }

  async function polish() {
    setError(null);
    setPending(true);
    const result = await postJson("/api/ai", { task: "polish", text: `${subject.text}\n\n${body.text}` });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPolished(typeof result.data.text === "string" ? result.data.text : "");
  }

  function setExtra(key: keyof typeof extras, value: string) {
    setExtras((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="grid gap-4">
      <Alert message={error} />
      <Notice message={notice} />
      <label className="field">
        <span>Letter</span>
        <select className="input" value={template.id} onChange={(event) => setTemplateId(event.target.value)}>
          {templates.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
              {item.customized ? "" : " (starter)"}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Date on the letter</span>
        <input className="input" type="date" value={letterDate} onChange={(event) => setLetterDate(event.target.value)} />
      </label>
      {!template.customized ? (
        <p className="rounded-md border border-brass/40 bg-amber-50 px-3 py-2 text-sm text-due">
          Starter wording — a placeholder for you to adapt in Templates. It is not an official Commission letter.
        </p>
      ) : null}
      {template.audience === "either" ? (
        <label className="field">
          <span>Address this copy to</span>
          <select className="input" value={party} onChange={(event) => setParty(event.target.value === "respondent" ? "respondent" : "complainant")}>
            <option value="complainant">The complainant</option>
            <option value="respondent">The respondent</option>
          </select>
        </label>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        {template.body.includes("respondent_reply") ? (
          <label className="field md:col-span-2">
            <span>Respondent&apos;s reply, to paste in</span>
            <textarea className="input min-h-24" value={extras.respondent_reply} onChange={(event) => setExtra("respondent_reply", event.target.value)} />
          </label>
        ) : null}
        {template.body.includes("complainant_reply") ? (
          <label className="field md:col-span-2">
            <span>Complainant&apos;s reply, to paste in</span>
            <textarea className="input min-h-24" value={extras.complainant_reply} onChange={(event) => setExtra("complainant_reply", event.target.value)} />
          </label>
        ) : null}
        {template.body.includes("closure_reason") ? (
          <label className="field md:col-span-2">
            <span>Reason or outcome line</span>
            <textarea className="input min-h-20" value={extras.closure_reason} onChange={(event) => setExtra("closure_reason", event.target.value)} />
          </label>
        ) : null}
        {template.body.includes("meeting_date") ? (
          <label className="field">
            <span>Mediation date</span>
            <input className="input" value={extras.meeting_date} onChange={(event) => setExtra("meeting_date", event.target.value)} />
          </label>
        ) : null}
        {template.body.includes("meeting_place") ? (
          <label className="field">
            <span>Mediation place</span>
            <input className="input" value={extras.meeting_place} onChange={(event) => setExtra("meeting_place", event.target.value)} />
          </label>
        ) : null}
      </div>
      {body.missing.length > 0 ? (
        <p className="text-sm text-ink/70">Still blank in this draft: {body.missing.join(", ")}.</p>
      ) : null}
      <article className="rounded-lg border border-line bg-white p-4">
        <h3 className="font-serif text-xl">{subject.text}</h3>
        <pre className="mt-3 whitespace-pre-wrap font-serif text-[15px] leading-7 text-ink">{body.text}</pre>
      </article>
      <div className="flex flex-wrap gap-2">
        <button className="btn" type="button" onClick={() => void copy(`${subject.text}\n\n${body.text}`)}>
          Copy draft
        </button>
        {mailto.href ? (
          <a className="btn-ghost" href={mailto.href}>
            Open in your email
          </a>
        ) : (
          <p className="self-center text-sm text-ink/70">{mailto.reason}</p>
        )}
        <form action={`/api/cases/${caseId}/print`} method="post" target="_blank">
          <input type="hidden" name="subject" value={subject.text} />
          <input type="hidden" name="body" value={body.text} />
          <button className="btn-ghost" type="submit">
            Print or save as PDF
          </button>
        </form>
        <button className="btn-brass" type="button" onClick={() => void polish()} disabled={pending}>
          {pending ? "Polishing…" : "Polish with AI"}
        </button>
        <p className="self-center text-sm text-ink/70">Polish sends this draft to OpenAI.</p>
      </div>
      {polished ? (
        <article className="rounded-lg border border-brass/40 bg-amber-50/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-due">AI suggestion — advisory, not a letter you must send</p>
          <pre className="mt-2 whitespace-pre-wrap font-serif text-[15px] leading-7">{polished}</pre>
          <button className="btn mt-3" type="button" onClick={() => void copy(polished)}>
            Copy polished draft
          </button>
        </article>
      ) : null}
    </div>
  );
}
