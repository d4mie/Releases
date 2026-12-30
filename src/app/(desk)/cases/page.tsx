import Link from "next/link";
import { ClockBadge, SampleBadge, StageBadge } from "@/components/bits";
import { SECTORS, STAGE_LABEL } from "@/domain/labels";
import { STAGES } from "@/domain/workflow";
import { todayInLagos } from "@/domain/dates";
import { listCases } from "@/lib/cases";
import { ensureReady } from "@/lib/ready";

export default async function CasesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; stage?: string; sector?: string; clock?: string; page?: string }>;
}) {
  const query = await searchParams;
  const filters = {
    q: query.q ?? "",
    stage: query.stage ?? "",
    sector: query.sector ?? "",
    clock: query.clock ?? "",
  };
  const today = todayInLagos();
  await ensureReady();
  const listed = await listCases(filters, today, Number(query.page ?? "1"));
  const files = listed.files;
  const pages = Math.max(1, Math.ceil(listed.total / listed.pageSize));
  const pageHref = (page: number) => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.stage) params.set("stage", filters.stage);
    if (filters.sector) params.set("sector", filters.sector);
    if (filters.clock) params.set("clock", filters.clock);
    if (page > 1) params.set("page", String(page));
    const text = params.toString();
    return text ? `/cases?${text}` : "/cases";
  };
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl">Cases</h1>
          <p className="text-sm text-ink/70">
            {listed.total} {listed.total === 1 ? "file matches" : "files match"}. Showing {files.length} on page {listed.page} of {pages}. Search looks at the reference, the names, and the summary.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn-brass" href="/cases/pdfs">
            Upload PDFs
          </Link>
          <Link className="btn-brass" href="/cases/import">
            Import spreadsheet
          </Link>
          <Link className="btn" href="/cases/new">
            New case
          </Link>
        </div>
      </div>
      <form className="card grid gap-3 p-4 md:grid-cols-4" method="get">
        <label className="field md:col-span-4">
          <span>Search</span>
          <input className="input" name="q" defaultValue={filters.q} placeholder="Name, company, or reference" />
        </label>
        <label className="field">
          <span>Stage</span>
          <select className="input" name="stage" defaultValue={filters.stage}>
            <option value="">Any stage</option>
            {STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_LABEL[stage]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Sector</span>
          <select className="input" name="sector" defaultValue={filters.sector}>
            <option value="">Any sector</option>
            {SECTORS.map((sector) => (
              <option key={sector} value={sector}>
                {sector}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Clock</span>
          <select className="input" name="clock" defaultValue={filters.clock}>
            <option value="">Any clock</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="due_today">Due today</option>
            <option value="overdue">Overdue</option>
          </select>
        </label>
        <div className="flex items-end">
          <button className="btn w-full" type="submit">
            Apply
          </button>
        </div>
      </form>
      {files.length === 0 ? <p className="text-sm text-ink/70">No files match.</p> : null}
      <ul className="grid gap-3">
        {files.map((file) => (
          <li key={file.id}>
            <Link href={`/cases/${file.id}`} className="card block p-4 hover:border-forest">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{file.ref}</span>
                <StageBadge stage={file.stage} />
                <ClockBadge stage={file.stage} deadlineOn={file.deadlineOn} today={today} />
                {file.isSample ? <SampleBadge /> : null}
              </span>
              <span className="mt-2 block text-sm">
                {file.complainantName} against {file.respondentName}
              </span>
              <span className="mt-1 block text-sm text-ink/60">
                {file.sector} · received {file.receivedOn}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <nav className="flex flex-wrap items-center gap-3 text-sm" aria-label="Case pages">
          {listed.page > 1 ? (
            <Link className="btn" href={pageHref(listed.page - 1)}>
              Previous
            </Link>
          ) : null}
          {listed.page < pages ? (
            <Link className="btn" href={pageHref(listed.page + 1)}>
              Next
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
