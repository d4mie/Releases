"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MERGE_FIELDS } from "@/domain/merge";
import { Alert, Notice } from "./bits";
import { postJson } from "./post";

export function TemplateEditor({
  id,
  subject,
  body,
  customized,
}: {
  id: string;
  subject: string;
  body: string;
  customized: boolean;
}) {
  const router = useRouter();
  const area = useRef<HTMLTextAreaElement>(null);
  const [nextSubject, setNextSubject] = useState(subject);
  const [nextBody, setNextBody] = useState(body);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  function insert(token: string) {
    const el = area.current;
    const start = el?.selectionStart ?? nextBody.length;
    const end = el?.selectionEnd ?? start;
    const value = `${nextBody.slice(0, start)}${token}${nextBody.slice(end)}`;
    setNextBody(value);
    requestAnimationFrame(() => {
      el?.focus();
      const cursor = start + token.length;
      el?.setSelectionRange(cursor, cursor);
    });
  }

  async function save() {
    setError(null);
    setNotice(null);
    setPending(true);
    const result = await postJson(`/api/templates/${id}`, { subject: nextSubject, body: nextBody });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice("Saved. New drafts use this wording.");
    router.refresh();
  }

  async function reset() {
    setError(null);
    setNotice(null);
    setPending(true);
    const result = await postJson(`/api/templates/${id}/reset`, {});
    setPending(false);
    setConfirmReset(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice("Restored the starter wording.");
    router.refresh();
    window.location.reload();
  }

  return (
    <div className="grid gap-4">
      <Alert message={error} />
      <Notice message={notice} />
      {!customized ? (
        <p className="rounded-md border border-brass/40 bg-amber-50 px-3 py-2 text-sm text-due">
          This is still the starter placeholder. Adapt it, then save. Reset puts the placeholder back.
        </p>
      ) : (
        <p className="text-sm text-ink/70">You have edited this letter. Reset restores the starter placeholder.</p>
      )}
      <label className="field">
        <span>Subject</span>
        <input className="input" value={nextSubject} onChange={(event) => setNextSubject(event.target.value)} />
      </label>
      <label className="field">
        <span>Letter</span>
        <textarea ref={area} className="input min-h-96 font-serif leading-7" value={nextBody} onChange={(event) => setNextBody(event.target.value)} />
      </label>
      <div>
        <p className="text-sm font-medium">Insert a merge field</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {MERGE_FIELDS.map((field) => (
            <button key={field.key} className="btn-ghost px-2 py-1 text-xs" type="button" title={field.hint} onClick={() => insert(`{{${field.key}}}`)}>
              {field.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn" type="button" disabled={pending} onClick={() => void save()}>
          {pending ? "Saving…" : "Save template"}
        </button>
        {confirmReset ? (
          <button className="btn-danger" type="button" disabled={pending} onClick={() => void reset()}>
            Yes, restore the starter
          </button>
        ) : (
          <button className="btn-ghost" type="button" onClick={() => setConfirmReset(true)}>
            Reset to starter
          </button>
        )}
      </div>
    </div>
  );
}
