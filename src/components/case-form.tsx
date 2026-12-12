"use client";

import { useState } from "react";
import { SECTORS } from "@/domain/labels";
import { Alert } from "./bits";
import { postJson } from "./post";

export function CaseForm({ today }: { today: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    const result = await postJson("/api/cases", body);
    if (!result.ok) {
      setPending(false);
      setError(result.error);
      return;
    }
    const id = result.data.id;
    window.location.assign(typeof id === "string" ? `/cases/${id}` : "/cases");
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <Alert message={error} />
      <div className="grid gap-4 md:grid-cols-2">
        <label className="field">
          <span>Complainant name</span>
          <input className="input" name="complainantName" required />
        </label>
        <label className="field">
          <span>Complainant email</span>
          <input className="input" name="complainantEmail" type="email" />
        </label>
        <label className="field">
          <span>Complainant phone</span>
          <input className="input" name="complainantPhone" />
        </label>
        <label className="field">
          <span>Complainant address</span>
          <input className="input" name="complainantAddress" />
        </label>
        <label className="field">
          <span>Respondent (company)</span>
          <input className="input" name="respondentName" required />
        </label>
        <label className="field">
          <span>Respondent email</span>
          <input className="input" name="respondentEmail" type="email" placeholder="Leave blank if there is none" />
        </label>
        <label className="field md:col-span-2">
          <span>Respondent postal address</span>
          <input className="input" name="respondentAddress" placeholder="Needed when the letter has to be physical" />
        </label>
        <label className="field">
          <span>Sector</span>
          <select className="input" name="sector" required defaultValue="">
            <option value="" disabled>
              Choose a sector
            </option>
            {SECTORS.map((sector) => (
              <option key={sector}>{sector}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Date received</span>
          <input className="input" name="receivedOn" type="date" defaultValue={today} required />
        </label>
        <label className="field md:col-span-2">
          <span>Complaint summary</span>
          <textarea className="input min-h-36" name="summary" required placeholder="Paste what the portal says, in your own words." />
        </label>
        <label className="field md:col-span-2">
          <span>Opening note (optional)</span>
          <textarea className="input min-h-20" name="note" />
        </label>
      </div>
      <button className="btn w-fit" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Open the file"}
      </button>
    </form>
  );
}
