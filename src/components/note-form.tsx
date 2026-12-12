"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Notice } from "./bits";
import { postJson } from "./post";

export function NoteForm({ caseId, today }: { caseId: string; today: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const result = await postJson(`/api/cases/${caseId}/notes`, {
      note: form.get("note"),
      actionDate: form.get("actionDate"),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice("Note added.");
    event.currentTarget.reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <Alert message={error} />
      <Notice message={notice} />
      <label className="field">
        <span>Note</span>
        <textarea className="input min-h-20" name="note" required />
      </label>
      <label className="field">
        <span>Date</span>
        <input className="input" type="date" name="actionDate" defaultValue={today} required />
      </label>
      <button className="btn w-fit" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add note"}
      </button>
    </form>
  );
}
