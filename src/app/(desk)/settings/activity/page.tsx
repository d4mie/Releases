import Link from "next/link";
import { listActivity } from "@/lib/activity";
import { ensureReady } from "@/lib/ready";

const LABELS: Record<string, string> = {
  sign_in: "Signed in",
  sign_in_failed: "Sign-in failed",
  setup_failed: "First-account setup failed",
  first_account_created: "First account created",
  sign_out: "Signed out",
  case_created: "Case created",
  cases_imported: "Spreadsheet imported",
  pdf_uploaded: "PDFs uploaded",
  stage_changed: "Stage changed",
  letter_generated: "Letter generated",
  officer_added: "Officer added",
  alert_sent: "Sign-in alert sent",
  alert_skipped: "Sign-in alert skipped",
  alert_failed: "Sign-in alert failed",
  alert_claimed: "Sign-in alert started",
};

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await ensureReady();
  const query = await searchParams;
  const listed = await listActivity(Number(query.page ?? "1"));
  const pages = Math.max(1, Math.ceil(listed.total / listed.pageSize));
  return (
    <div className="grid gap-4">
      <div>
        <Link href="/settings" className="text-sm text-forest">
          Settings
        </Link>
        <h1 className="mt-2 font-serif text-4xl">Activity</h1>
        <p className="mt-1 text-sm text-ink/70">
          {listed.total} {listed.total === 1 ? "entry" : "entries"}. Newest first. Passwords, setup codes, and complaint text are not kept here.
        </p>
      </div>
      {listed.events.length === 0 ? <p className="text-sm text-ink/70">Nothing has been recorded yet.</p> : null}
      <ol className="grid gap-2">
        {listed.events.map((event) => (
          <li key={event.id} className="card p-3 text-sm">
            <p className="font-semibold">{LABELS[event.kind] ?? event.kind}</p>
            <p className="text-ink/70">
              {event.actorName || "Unknown"} {event.actorEmail ? `· ${event.actorEmail}` : ""} · {event.createdAt}
            </p>
            {event.detail ? <p className="mt-1 text-ink/80">{event.detail}</p> : null}
          </li>
        ))}
      </ol>
      {pages > 1 ? (
        <nav className="flex gap-3 text-sm">
          {listed.page > 1 ? <Link href={`/settings/activity?page=${listed.page - 1}`}>Previous</Link> : null}
          {listed.page < pages ? <Link href={`/settings/activity?page=${listed.page + 1}`}>Next</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
