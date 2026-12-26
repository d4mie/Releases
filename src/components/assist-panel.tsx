"use client";

import { useState } from "react";
import { Alert } from "./bits";
import { postJson } from "./post";

export function AssistPanel({ caseId, aiOn }: { caseId: string; aiOn: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [mandate, setMandate] = useState<string | null>(null);
  const [classified, setClassified] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [pending, setPending] = useState<"mandate" | "classify" | null>(null);

  async function run(task: "mandate" | "classify") {
    setError(null);
    setPending(task);
    const result = await postJson("/api/ai", { task, caseId, text: reply });
    setPending(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const text = typeof result.data.text === "string" ? result.data.text : "";
    if (task === "mandate") setMandate(text);
    else setClassified(text);
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink/70">
        {aiOn
          ? "AI readings are advisory. They are not legal advice, and they do not move the file. A mandate check, a reply summary, or a polish sends the complaint text to OpenAI."
          : "No AI key is set, so this stays on a checklist and a keyword hint. The file still moves with the buttons above."}
      </p>
      <Alert message={error} />
      <button className="btn w-fit" type="button" disabled={pending !== null} onClick={() => void run("mandate")}>
        {pending === "mandate" ? "Reading…" : aiOn ? "Advisory mandate check" : "Show the mandate checklist"}
      </button>
      {mandate ? <pre className="whitespace-pre-wrap rounded-lg border border-line bg-white p-3 text-sm leading-6">{mandate}</pre> : null}
      <label className="field">
        <span>Paste a respondent reply</span>
        <textarea className="input min-h-28" value={reply} onChange={(event) => setReply(event.target.value)} />
      </label>
      <button className="btn-ghost w-fit" type="button" disabled={pending !== null || reply.trim().length < 8} onClick={() => void run("classify")}>
        {pending === "classify" ? "Reading…" : aiOn ? "Summarise and classify" : "Keyword hint"}
      </button>
      {classified ? <pre className="whitespace-pre-wrap rounded-lg border border-line bg-white p-3 text-sm leading-6">{classified}</pre> : null}
    </div>
  );
}
