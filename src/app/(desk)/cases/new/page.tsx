import { CaseForm } from "@/components/case-form";
import { todayInLagos } from "@/domain/dates";

export default function NewCasePage() {
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="font-serif text-4xl">New case</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-ink/75">
          Paste what the portal shows. The file opens at the preliminary assessment: within mandate, or close and redirect.
        </p>
      </div>
      <div className="card p-4 sm:p-6">
        <CaseForm today={todayInLagos()} />
      </div>
    </div>
  );
}
