import { STAGE_LABEL } from "@/domain/labels";
import { todayInLagos, formatLongDate } from "@/domain/dates";
import { buildReport } from "@/lib/reports";
import { ensureReady } from "@/lib/ready";

export default async function ReportsPage() {
  const today = todayInLagos();
  await ensureReady();
  const report = await buildReport(today);
  const maxMonth = Math.max(1, ...report.monthly.map((row) => row.count));
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl">Reports</h1>
          <p className="text-sm text-ink/70">As of {formatLongDate(today)}. Closed includes resolved, mediated, and outside mandate.</p>
        </div>
        <a className="btn" href="/api/reports/csv">
          Download CSV
        </a>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Pending", report.pending],
          ["Closed", report.resolved],
          ["Overdue", report.overdue],
        ].map(([label, count]) => (
          <section key={label} className="card p-4">
            <p className="text-sm text-ink/60">{label}</p>
            <p className="font-serif text-4xl">{count}</p>
          </section>
        ))}
      </div>
      <section className="card p-4">
        <h2 className="font-serif text-2xl">By stage</h2>
        <table className="mt-3 w-full text-left text-sm">
          <tbody>
            {report.byStage.map((row) => (
              <tr key={row.stage} className="border-t border-line">
                <th className="py-2 font-medium">{STAGE_LABEL[row.stage]}</th>
                <td className="py-2 text-right">{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card p-4">
        <h2 className="font-serif text-2xl">By sector</h2>
        {report.bySector.length === 0 ? <p className="mt-2 text-sm text-ink/70">No cases yet.</p> : null}
        <table className="mt-3 w-full text-left text-sm">
          <tbody>
            {report.bySector.map((row) => (
              <tr key={row.sector} className="border-t border-line">
                <th className="py-2 font-medium">{row.sector}</th>
                <td className="py-2 text-right">{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card p-4">
        <h2 className="font-serif text-2xl">Received by month</h2>
        <ul className="mt-4 grid gap-2">
          {report.monthly.map((row) => (
            <li key={row.month} className="grid grid-cols-[5rem_1fr_2rem] items-center gap-3 text-sm">
              <span>{row.month}</span>
              <span className="h-3 rounded-full bg-forest/15">
                <span className="block h-3 rounded-full bg-forest" style={{ width: `${Math.round((row.count / maxMonth) * 100)}%` }} />
              </span>
              <span className="text-right">{row.count}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
