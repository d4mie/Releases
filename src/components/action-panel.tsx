"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ActionChoice } from "@/domain/preview";
import { Alert, Notice } from "./bits";
import { postJson } from "./post";

export function ActionPanel({
  caseId,
  today,
  choices,
  hasEmail,
}: {
  caseId: string;
  today: string;
  choices: ActionChoice[];
  hasEmail: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function log(choice: ActionChoice, form: HTMLFormElement) {
    setError(null);
    setNotice(null);
    setPending(choice.action);
    const data = new FormData(form);
    const result = await postJson(`/api/cases/${caseId}/actions`, {
      action: choice.action,
      actionDate: data.get("actionDate"),
      channel: data.get("channel") || null,
      reason: data.get("reason") || "",
    });
    setPending(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const templateId = typeof result.data.templateId === "string" ? result.data.templateId : "";
    setNotice("Logged. The draft for this step is below, ready to copy.");
    router.replace(templateId ? `/cases/${caseId}?draft=${templateId}` : `/cases/${caseId}`);
    router.refresh();
  }

  if (choices.length === 0) {
    return <p className="text-sm text-ink/70">This file is closed. You can still add a note on the timeline.</p>;
  }

  return (
    <div className="grid gap-4">
      <Alert message={error} />
      <Notice message={notice} />
      {choices.map((choice) => (
        <form
          key={choice.action}
          className="grid gap-3 rounded-lg border border-line bg-paper/60 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void log(choice, event.currentTarget);
          }}
        >
          <div>
            <p className="font-semibold">{choice.label}</p>
            <p className="mt-1 text-sm text-ink/70">{choice.detail}</p>
          </div>
          {choice.disabledReason ? <p className="text-sm text-due">{choice.disabledReason}</p> : null}
          <label className="field">
            <span>Date of this step</span>
            <input className="input" type="date" name="actionDate" defaultValue={today} required disabled={!choice.enabled} />
          </label>
          {choice.needsChannel ? (
            <label className="field">
              <span>How it went out</span>
              <select className="input" name="channel" defaultValue={hasEmail ? "email" : "letter"} disabled={!choice.enabled}>
                <option value="email" disabled={!hasEmail}>
                  Email{hasEmail ? "" : " — no address on file"}
                </option>
                <option value="letter">Physical letter</option>
              </select>
            </label>
          ) : null}
          <label className="field">
            <span>{choice.needsReason ? "Reason" : "Note (optional)"}</span>
            <textarea className="input min-h-20" name="reason" required={choice.needsReason} disabled={!choice.enabled} />
          </label>
          <button className="btn w-fit" type="submit" disabled={!choice.enabled || pending !== null}>
            {pending === choice.action ? "Saving…" : "Log this step"}
          </button>
        </form>
      ))}
    </div>
  );
}
