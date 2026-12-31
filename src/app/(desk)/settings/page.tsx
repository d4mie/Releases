import Link from "next/link";
import { HolidayEditor, LetterheadForm, OfficerForm, ProfileForm } from "@/components/settings-forms";
import { currentOfficer } from "@/lib/session";
import { listHolidays, loadSettings } from "@/lib/settings";
import { listOfficers } from "@/lib/auth";
import { ensureReady } from "@/lib/ready";
import { notFound } from "next/navigation";

export default async function SettingsPage() {
  const officer = await currentOfficer();
  if (!officer) notFound();
  await ensureReady();
  const [settings, holidays, officers] = await Promise.all([loadSettings(), listHolidays(), listOfficers()]);
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-serif text-4xl">Settings</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-ink/75">
          The letterhead is plain text you control. Leave the crest off until your office gives you one to use.
        </p>
        <p className="mt-2 text-sm">
          <Link className="text-forest underline" href="/settings/activity">
            Activity log
          </Link>
        </p>
      </div>
      <section className="card p-4 sm:p-6">
        <h2 className="font-serif text-2xl">Letterhead and clocks</h2>
        <div className="mt-4">
          <LetterheadForm settings={settings} />
        </div>
      </section>
      <section className="card p-4 sm:p-6">
        <h2 className="font-serif text-2xl">Your name on letters</h2>
        <div className="mt-4">
          <ProfileForm name={officer.name} title={officer.title} />
        </div>
      </section>
      <section className="card p-4 sm:p-6">
        <h2 className="font-serif text-2xl">Officers</h2>
        <p className="mt-1 text-sm text-ink/70">Everyone who can sign in sees the same files. This is one desk, not a private inbox.</p>
        <ul className="mt-3 text-sm">
          {officers.map((person) => (
            <li key={person.id}>
              {person.name} · {person.email}
            </li>
          ))}
        </ul>
        <div className="mt-4">
          <OfficerForm />
        </div>
      </section>
      <section className="card p-4 sm:p-6">
        <h2 className="font-serif text-2xl">Public holidays</h2>
        <div className="mt-4">
          <HolidayEditor holidays={holidays} />
        </div>
      </section>
    </div>
  );
}
