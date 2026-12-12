import { deadlineStatus } from "@/domain/deadlines";
import { formatLongDate } from "@/domain/dates";
import { STAGE_LABEL } from "@/domain/labels";
import { isTerminal, type Stage } from "@/domain/workflow";

export function StageBadge({ stage }: { stage: Stage }) {
  const closed = isTerminal(stage);
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${closed ? "bg-ink/10 text-ink/70" : "bg-forest-soft text-forest-deep"}`}>
      {STAGE_LABEL[stage]}
    </span>
  );
}

export function ClockBadge({
  stage,
  deadlineOn,
  today,
}: {
  stage: Stage;
  deadlineOn: string | null;
  today: string;
}) {
  if (stage !== "with_respondent" && stage !== "reminder_sent") return null;
  const status = deadlineStatus(deadlineOn, today);
  if (status === "none" || !deadlineOn) return null;
  const label =
    status === "overdue" ? `Overdue · ${formatLongDate(deadlineOn)}` : status === "due_today" ? "Due today" : `Due ${formatLongDate(deadlineOn)}`;
  const tone =
    status === "overdue" ? "bg-red-50 text-overdue" : status === "due_today" ? "bg-amber-50 text-due" : "bg-white text-ink/70";
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{label}</span>;
}

export function SampleBadge() {
  return <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-due">Sample</span>;
}

export function Alert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="alert">
      {message}
    </p>
  );
}

export function Notice({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="ok">{message}</p>;
}
