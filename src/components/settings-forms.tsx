"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Holiday } from "@/domain/holidays";
import type { DeskSettings } from "@/lib/settings";
import { Alert, Notice } from "./bits";
import { postJson } from "./post";

export function LetterheadForm({ settings }: { settings: DeskSettings }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    const form = new FormData(event.currentTarget);
    const result = await postJson("/api/settings", Object.fromEntries(form.entries()));
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice("Letterhead saved. It will appear on the next letter you print.");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <Alert message={error} />
      <Notice message={notice} />
      <label className="field">
        <span>Office name</span>
        <input className="input" name="officeName" defaultValue={settings.officeName} required />
      </label>
      <label className="field">
        <span>Address</span>
        <textarea className="input min-h-20" name="officeAddress" defaultValue={settings.officeAddress} />
      </label>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="field">
          <span>Phone</span>
          <input className="input" name="officePhone" defaultValue={settings.officePhone} />
        </label>
        <label className="field">
          <span>Email</span>
          <input className="input" name="officeEmail" defaultValue={settings.officeEmail} />
        </label>
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">How deadlines count</legend>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="deadlineMode" value="calendar" defaultChecked={settings.deadlineMode === "calendar"} />
          <span>Calendar days, including weekends and public holidays.</span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="deadlineMode" value="working" defaultChecked={settings.deadlineMode === "working"} />
          <span>Working days. Saturdays, Sundays, and the holiday list below are skipped. Clocks already on a file stay as they were logged.</span>
        </label>
      </fieldset>
      <button className="btn w-fit" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save letterhead and clocks"}
      </button>
    </form>
  );
}

export function ProfileForm({ name, title }: { name: string; title: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const form = new FormData(event.currentTarget);
    const result = await postJson("/api/profile", Object.fromEntries(form.entries()));
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice("Your name and title will go on letters you draft.");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <Alert message={error} />
      <Notice message={notice} />
      <label className="field">
        <span>Name</span>
        <input className="input" name="name" defaultValue={name} required />
      </label>
      <label className="field">
        <span>Title</span>
        <input className="input" name="title" defaultValue={title} required />
      </label>
      <button className="btn w-fit" type="submit">
        Save profile
      </button>
    </form>
  );
}

export function OfficerForm() {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const form = new FormData(event.currentTarget);
    const result = await postJson("/api/officers", Object.fromEntries(form.entries()));
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice("Colleague added. Tell them the email and password yourself.");
    event.currentTarget.reset();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <Alert message={error} />
      <Notice message={notice} />
      <label className="field">
        <span>Name</span>
        <input className="input" name="name" required />
      </label>
      <label className="field">
        <span>Email</span>
        <input className="input" name="email" type="email" required />
      </label>
      <label className="field">
        <span>Password</span>
        <input className="input" name="password" type="password" minLength={10} required />
      </label>
      <button className="btn w-fit" type="submit">
        Add an officer
      </button>
    </form>
  );
}

export function HolidayEditor({ holidays }: { holidays: Holiday[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const result = await postJson("/api/holidays", Object.fromEntries(form.entries()));
    if (!result.ok) {
      setError(result.error);
      return;
    }
    event.currentTarget.reset();
    router.refresh();
  }

  async function remove(date: string) {
    setError(null);
    const result = await postJson("/api/holidays/remove", { date });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid gap-3">
      <Alert message={error} />
      <p className="text-sm text-ink/70">
        Islamic holidays follow a Federal Government announcement. Dates marked provisional are estimates until the Ministry of Interior declares them. Weekends are already skipped in working-day mode.
      </p>
      <form onSubmit={add} className="grid gap-3 md:grid-cols-[1fr_2fr_auto]">
        <input className="input" type="date" name="date" required />
        <input className="input" name="name" placeholder="Holiday name" required />
        <button className="btn" type="submit">
          Add
        </button>
      </form>
      <ul className="divide-y divide-line rounded-lg border border-line bg-white">
        {holidays.map((holiday) => (
          <li key={holiday.date} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span>
              <span className="font-medium">{holiday.date}</span> · {holiday.name}
            </span>
            <button className="btn-ghost px-2 py-1 text-xs" type="button" onClick={() => void remove(holiday.date)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ClearSamples() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function clear() {
    setError(null);
    setPending(true);
    const result = await postJson("/api/samples/clear", {});
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid gap-2">
      <Alert message={error} />
      <button className="btn-danger w-fit" type="button" disabled={pending} onClick={() => void clear()}>
        {pending ? "Removing…" : "Remove sample cases"}
      </button>
    </div>
  );
}
