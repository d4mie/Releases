import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionPanel } from "@/components/action-panel";
import { AssistPanel } from "@/components/assist-panel";
import { ClockBadge, SampleBadge, StageBadge } from "@/components/bits";
import { DraftPanel } from "@/components/draft-panel";
import { NoteForm } from "@/components/note-form";
import { formatLongDate, formatStamp, todayInLagos } from "@/domain/dates";
import { deadlineStatus } from "@/domain/deadlines";
import { ACTION_LABEL, STAGE_HINT } from "@/domain/labels";
import { previewActions } from "@/domain/preview";
import { getCase } from "@/lib/cases";
import { aiConfigured } from "@/lib/ai";
import { currentOfficer } from "@/lib/session";
import { holidayDates, listTemplates, loadSettings } from "@/lib/settings";
import { ensureReady } from "@/lib/ready";

function when(action: string, events: { action: string; occurredOn: string }[]): string {
  const found = [...events].reverse().find((event) => event.action === action);
  return found ? formatLongDate(found.occurredOn) : "";
}

export default async function CasePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ draft?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  await ensureReady();
  const found = await getCase(id);
  if (!found) notFound();
  const officer = await currentOfficer();
  if (!officer) notFound();
  const today = todayInLagos();
  const [settings, templates, holidays] = await Promise.all([loadSettings(), listTemplates(), holidayDates()]);
  const { file, events } = found;
  const choices = previewActions(file, today, settings.deadlineMode, holidays);
  const legal =
    file.stage === "reminder_sent" && deadlineStatus(file.deadlineOn, today) !== "upcoming" && deadlineStatus(file.deadlineOn, today) !== "none";
  const base = {
    case_ref: file.ref,
    complainant_name: file.complainantName,
    complainant_email: file.complainantEmail,
    complainant_phone: file.complainantPhone,
    complainant_address: file.complainantAddress,
    respondent_name: file.respondentName,
    respondent_email: file.respondentEmail,
    respondent_address: file.respondentAddress,
    complaint_summary: file.summary,
    sector: file.sector,
    today: formatLongDate(today),
    received_on: formatLongDate(file.receivedOn),
    deadline: file.deadlineOn ? formatLongDate(file.deadlineOn) : "",
    acknowledgement_date: when("send_acknowledgement", events),
    sent_to_respondent_date: when("send_to_respondent", events),
    reminder_date: when("send_reminder", events),
    officer_name: officer.name,
    officer_title: officer.title,
    office_name: settings.officeName,
    office_address: settings.officeAddress,
    office_phone: settings.officePhone,
    office_email: settings.officeEmail,
    channel: "",
  };

  return (
    <div className="grid gap-6">
      <div>
        <Link href="/cases" className="text-sm text-forest">
          All cases
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="font-serif text-4xl">{file.ref}</h1>
          <StageBadge stage={file.stage} />
          <ClockBadge stage={file.stage} deadlineOn={file.deadlineOn} today={today} />
          {file.isSample ? <SampleBadge /> : null}
        </div>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-ink/80">{STAGE_HINT[file.stage]}</p>
        {legal ? (
          <p className="mt-3 rounded-md border border-overdue/30 bg-red-50 px-3 py-2 text-sm text-overdue">
            The extra 5 days are due. If nothing has come in, refer this file to Legal.
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="card p-4">
          <h2 className="font-serif text-2xl">The complaint</h2>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink/50">Complainant</dt>
              <dd>{file.complainantName}</dd>
              <dd className="text-ink/70">{file.complainantEmail || "No email"}</dd>
              <dd className="text-ink/70">{file.complainantPhone}</dd>
              <dd className="text-ink/70">{file.complainantAddress}</dd>
            </div>
            <div>
              <dt className="text-ink/50">Respondent</dt>
              <dd>{file.respondentName}</dd>
              <dd className="text-ink/70">{file.respondentEmail || "No email — use a physical letter"}</dd>
              <dd className="text-ink/70">{file.respondentAddress}</dd>
            </div>
            <div>
              <dt className="text-ink/50">Sector</dt>
              <dd>{file.sector}</dd>
            </div>
            <div>
              <dt className="text-ink/50">Received</dt>
              <dd>{formatLongDate(file.receivedOn)}</dd>
            </div>
          </dl>
          {file.shortSummary ? (
            <div className="mt-4 rounded-md bg-paper px-3 py-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-forest">
                {file.summarySource === "gemini"
                  ? "AI summary from Gemini"
                  : file.summarySource === "openai"
                    ? "AI summary from OpenAI"
                    : "Key excerpt, not an AI summary"}
              </p>
              <p className="mt-1 text-sm leading-6">{file.shortSummary}</p>
            </div>
          ) : null}
          <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{file.summary}</p>
          {file.pdfName ? (
            <p className="mt-3 text-sm">
              <a className="text-forest underline" href={`/api/cases/${file.id}/pdf`}>
                Open the original PDF ({file.pdfName})
              </a>
            </p>
          ) : null}
        </section>
        <section className="card p-4">
          <h2 className="font-serif text-2xl">Next step</h2>
          <div className="mt-3">
            <ActionPanel caseId={file.id} today={today} choices={choices} hasEmail={file.respondentEmail.trim() !== ""} />
          </div>
        </section>
      </div>

      <section className="card p-4" id="draft">
        <h2 className="font-serif text-2xl">Draft</h2>
        <p className="mt-1 text-sm text-ink/70">Copy it into the portal, open it in your own email, or print it for a physical letter.</p>
        <div className="mt-4">
          <DraftPanel
            key={query.draft ?? "draft"}
            caseId={file.id}
            templates={templates}
            base={base}
            initialTemplate={query.draft ?? null}
            complainantName={file.complainantName}
            respondentName={file.respondentName}
            complainantEmail={file.complainantEmail}
            respondentEmail={file.respondentEmail}
            today={today}
            deadlineMode={settings.deadlineMode}
            holidays={[...holidays]}
          />
        </div>
      </section>

      <section className="card p-4">
        <h2 className="font-serif text-2xl">First look</h2>
        <div className="mt-3">
          <AssistPanel caseId={file.id} aiOn={aiConfigured()} />
        </div>
      </section>

      <section className="card p-4">
        <h2 className="font-serif text-2xl">Timeline</h2>
        <ol className="mt-4 border-l-2 border-forest/20 pl-4">
          {events.map((event) => (
            <li key={event.id} className="mb-4">
              <p className="text-sm font-semibold">{ACTION_LABEL[event.action] ?? event.action}</p>
              <p className="text-xs text-ink/50">
                {formatLongDate(event.occurredOn)}
                {event.channel ? ` · ${event.channel}` : ""} · {event.actorEmail} · logged {formatStamp(event.createdAt)}
              </p>
              {event.note ? <p className="mt-1 whitespace-pre-wrap text-sm text-ink/80">{event.note}</p> : null}
            </li>
          ))}
        </ol>
        <div className="mt-2 border-t border-line pt-4">
          <h3 className="font-semibold">Add a note</h3>
          <div className="mt-2">
            <NoteForm caseId={file.id} today={today} />
          </div>
        </div>
      </section>
    </div>
  );
}
