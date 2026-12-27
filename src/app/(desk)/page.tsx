import Link from "next/link";
import { ClockBadge, SampleBadge, StageBadge } from "@/components/bits";
import { ClearSamples } from "@/components/settings-forms";
import { ACTION_LABEL } from "@/domain/labels";
import { formatLongDate } from "@/domain/dates";
import { deadlineStatus } from "@/domain/deadlines";
import { todayInLagos } from "@/domain/dates";
import { dashboard, type CaseFile } from "@/lib/cases";
import { ensureReady } from "@/lib/ready";

function FileRow({ file, today }: { file: CaseFile; today: string }) {
  const legal = file.stage === "reminder_sent" && deadlineStatus(file.deadlineOn, today) !== "upcoming";
  return (
    <li>
      <Link href={`/cases/${file.id}`} className="grid gap-1 rounded-lg px-2 py-2 hover:bg-paper">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{file.ref}</span>
          <StageBadge stage={file.stage} />
          <ClockBadge stage={file.stage} deadlineOn={file.deadlineOn} today={today} />
          {file.isSample ? <SampleBadge /> : null}
          {legal ? <span className="text-xs font-semibold text-overdue">Refer to Legal</span> : null}
        </span>
        <span className="text-sm text-ink/80">
          {file.complainantName} · {file.respondentName}
        </span>
      </Link>
    </li>
  );
}

function Pile({
  title,
  files,
  total,
  today,
  empty,
}: {
  title: string;
  files: CaseFile[];
  total: number;
  today: string;
  empty: string;
}) {
  return (
    <section className="card p-4">
      <h2 className="font-serif text-2xl">{title}</h2>
      <p className="text-sm text-ink/60">
        {total}
        {total > files.length ? ` · showing the first ${files.length}` : ""}
      </p>
      {files.length === 0 ? <p className="mt-3 text-sm text-ink/70">{empty}</p> : null}
      <ul className="mt-2 divide-y divide-line">
        {files.map((file) => (
          <FileRow key={file.id} file={file} today={today} />
        ))}
      </ul>
    </section>
  );
}

export default async function HomePage() {
  const today = todayInLagos();
  await ensureReady();
  const board = await dashboard(today);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl">Today</h1>
          <p className="mt-1 text-sm text-ink/70">{formatLongDate(today)} · {board.openCount} open {board.openCount === 1 ? "file" : "files"}</p>
        </div>
        <Link className="btn" href="/cases/new">
          New case
        </Link>
      </div>
      {board.sampleCount > 0 ? (
        <section className="rounded-xl border border-brass/40 bg-amber-50 px-4 py-3">
          <p className="text-sm text-ink/80">
            Files marked sample are fictional, so you can click through every branch. Remove them before you paste a real complaint.
          </p>
          <div className="mt-3">
            <ClearSamples />
          </div>
        </section>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">
        <Pile title="Overdue" files={board.overdue} total={board.overdueCount} today={today} empty="Nothing is overdue." />
        <Pile title="Due today" files={board.dueToday} total={board.dueTodayCount} today={today} empty="Nothing is due today." />
        <Pile title="Coming up" files={board.upcoming} total={board.upcomingCount} today={today} empty="No clock falls in the next three days." />
      </div>
      <section className="card p-4">
        <h2 className="font-serif text-2xl">Latest on the files</h2>
        <ul className="mt-3 divide-y divide-line">
          {board.recent.map((item) => (
            <li key={item.id} className="py-2 text-sm">
              <Link href={`/cases/${item.caseId}`} className="font-semibold text-forest">
                {item.ref}
              </Link>{" "}
              <span className="text-ink/80">{ACTION_LABEL[item.action] ?? item.action}</span>
              <span className="text-ink/50"> · {formatLongDate(item.occurredOn)}</span>
              {item.note ? <p className="text-ink/70">{item.note}</p> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
