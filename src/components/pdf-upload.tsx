"use client";

import { useState } from "react";
import { SECTORS } from "@/domain/labels";
import type { PdfFields } from "@/domain/pdf-fields";
import { Alert } from "./bits";

type Item = {
  fileId: string;
  filename: string;
  error: string | null;
  scanned: boolean;
  fields: PdfFields;
  summary: string;
  summarySource: "excerpt" | "gemini" | "openai" | "none";
  summaryLabel: string;
  notes: string[];
  duplicate: string | null;
  include: boolean;
};

const FIELD_ORDER: { key: keyof PdfFields; label: string }[] = [
  { key: "ref", label: "Portal reference" },
  { key: "complainantName", label: "Complainant name" },
  { key: "complainantEmail", label: "Complainant email" },
  { key: "complainantPhone", label: "Complainant phone" },
  { key: "complainantAddress", label: "Complainant address" },
  { key: "respondentName", label: "Respondent" },
  { key: "respondentEmail", label: "Respondent email" },
  { key: "respondentAddress", label: "Respondent address" },
  { key: "sector", label: "Sector" },
  { key: "receivedOn", label: "Date received" },
  { key: "details", label: "Complaint details" },
];

export function PdfUpload({ provider }: { provider: string | null }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [batchId, setBatchId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setPending(true);
    setError(null);
    setDone(null);
    const body = new FormData();
    for (const file of list) body.append("files", file);
    try {
      const response = await fetch("/api/cases/pdfs/preview", { method: "POST", body });
      const data = (await response.json().catch(() => null)) as { error?: string; batchId?: string; items?: Item[] } | null;
      if (!response.ok || !data?.items) {
        setError(data?.error || "The PDFs could not be read. Try again.");
        setItems(null);
      } else {
        setBatchId(data.batchId ?? "");
        setItems(data.items.map((item) => ({ ...item, include: !item.error && !item.duplicate })));
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
    setPending(false);
  }

  async function save() {
    if (!items) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/cases/pdfs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          batchId,
          items: items.map((item) => ({
            fileId: item.fileId,
            include: item.include,
            fields: item.fields,
            summary: item.summary,
            summarySource: item.summarySource,
          })),
        }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string; created?: number } | null;
      if (!response.ok) setError(data?.error || "Nothing was saved. Try again.");
      else {
        setDone(`Saved ${data?.created ?? 0} complaints. Nothing else from this batch was saved.`);
        setItems(null);
      }
    } catch {
      setError("Could not reach the server. Nothing was saved.");
    }
    setPending(false);
  }

  return (
    <div className="grid gap-4">
      <Alert message={error} />
      {done ? <p className="rounded-md border border-forest/30 bg-white px-3 py-2 text-sm">{done}</p> : null}
      <p className="text-sm leading-6 text-ink/75">
        {provider === "gemini"
          ? "A Gemini key is set. Complaint text, and scanned PDFs, are sent to Google Gemini to fill the fields and write the summary."
          : provider === "openai"
            ? "An OpenAI key is set. Complaint text is sent to OpenAI to fill the fields and write the summary. A scanned PDF still needs to be filled by hand unless a Gemini key is set."
            : "No AI key is set. Fields come from the form labels, and each summary is a key excerpt, not an AI summary."}
      </p>
      <label className="field">
        <span>PDF complaints</span>
        <input className="input" type="file" accept="application/pdf,.pdf" multiple onChange={(event) => void onFiles(event.target.files)} />
      </label>
      {pending ? <p className="text-sm text-ink/70">Reading the PDFs…</p> : null}
      {items ? (
        <div className="grid gap-4">
          <p className="text-sm text-ink/70">
            {items.length} {items.length === 1 ? "file" : "files"} read. {items.filter((item) => item.include).length} selected to save. Uncheck any you do not want. A failed file does not stop the rest.
          </p>
          {items.map((item, index) => (
            <section key={item.fileId} className="card grid gap-3 p-4">
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={item.include}
                  disabled={Boolean(item.error)}
                  onChange={(event) => {
                    const next = [...items];
                    next[index] = { ...item, include: event.target.checked };
                    setItems(next);
                  }}
                />
                {item.filename}
              </label>
              {item.error ? <p className="text-sm text-overdue">{item.error}</p> : null}
              {item.duplicate ? <p className="text-sm text-overdue">{item.duplicate}</p> : null}
              {item.notes.map((note) => (
                <p key={note} className="text-sm text-ink/70">
                  {note}
                </p>
              ))}
              {!item.error ? (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wide text-forest">{item.summaryLabel}</p>
                  <label className="field">
                    <span>Summary</span>
                    <textarea
                      className="input min-h-20"
                      value={item.summary}
                      onChange={(event) => {
                        const next = [...items];
                        next[index] = { ...item, summary: event.target.value };
                        setItems(next);
                      }}
                    />
                  </label>
                  <div className="grid gap-3 md:grid-cols-2">
                    {FIELD_ORDER.map((field) => (
                      <label className="field" key={field.key}>
                        <span>{field.label}</span>
                        {field.key === "sector" ? (
                          <select
                            className="input"
                            value={item.fields.sector}
                            onChange={(event) => {
                              const next = [...items];
                              next[index] = { ...item, fields: { ...item.fields, sector: event.target.value } };
                              setItems(next);
                            }}
                          >
                            <option value="">Choose a sector</option>
                            {SECTORS.map((sector) => (
                              <option key={sector}>{sector}</option>
                            ))}
                          </select>
                        ) : field.key === "details" ? (
                          <textarea
                            className="input min-h-24"
                            value={item.fields.details}
                            onChange={(event) => {
                              const next = [...items];
                              next[index] = { ...item, fields: { ...item.fields, details: event.target.value } };
                              setItems(next);
                            }}
                          />
                        ) : (
                          <input
                            className="input"
                            value={item.fields[field.key]}
                            onChange={(event) => {
                              const next = [...items];
                              next[index] = { ...item, fields: { ...item.fields, [field.key]: event.target.value } };
                              setItems(next);
                            }}
                          />
                        )}
                      </label>
                    ))}
                  </div>
                </>
              ) : null}
            </section>
          ))}
          <button className="btn" type="button" disabled={pending || items.every((item) => !item.include)} onClick={() => void save()}>
            Save selected complaints
          </button>
        </div>
      ) : null}
    </div>
  );
}
