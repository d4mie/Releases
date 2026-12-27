"use client";

import { useMemo, useState } from "react";
import { FIELD_LABEL, IMPORT_FIELDS, type ColumnMap, type ImportField } from "@/domain/import-sheet";
import { Alert } from "./bits";

type Problem = { rowNumber: number; reason: string };

type Preview = {
  headers: string[];
  mapping: ColumnMap;
  missing: string[];
  rowCount: number;
  validCount: number;
  invalid: Problem[];
  duplicates: Problem[];
  sample: { rowNumber: number; ref: string; complainantName: string; respondentName: string; receivedOn: string }[];
  importableCount: number;
};

async function send(url: string, body: FormData): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string; data: Record<string, unknown> | null }> {
  try {
    const response = await fetch(url, { method: "POST", body });
    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok) {
      const error = data && typeof data.error === "string" ? data.error : "That did not work. Try again.";
      return { ok: false, error, data };
    }
    return { ok: true, data: data ?? {} };
  } catch {
    return { ok: false, error: "Could not reach the server. Check your connection and try again.", data: null };
  }
}

export function ImportForm() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<ColumnMap>({});
  const [policy, setPolicy] = useState<"reject" | "skip">("reject");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const blocked = useMemo(() => {
    if (!preview) return true;
    if (preview.missing.length > 0) return true;
    if (policy === "reject" && (preview.invalid.length > 0 || preview.duplicates.length > 0)) return true;
    if (policy === "skip" && preview.importableCount === 0) return true;
    return preview.validCount === 0;
  }, [preview, policy]);

  async function runPreview(nextFile: File, nextMap?: ColumnMap) {
    setPending(true);
    setError(null);
    setDone(null);
    const body = new FormData();
    body.set("file", nextFile);
    if (nextMap) body.set("mapping", JSON.stringify(nextMap));
    const result = await send("/api/cases/import/preview", body);
    setPending(false);
    if (!result.ok) {
      setPreview(null);
      setError(result.error);
      return;
    }
    const data = result.data as unknown as Preview;
    setPreview(data);
    setMapping(data.mapping ?? {});
  }

  async function onCommit() {
    if (!file || !preview) return;
    setPending(true);
    setError(null);
    const body = new FormData();
    body.set("file", file);
    body.set("mapping", JSON.stringify(mapping));
    body.set("policy", policy);
    const result = await send("/api/cases/import", body);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const imported = typeof result.data.imported === "number" ? result.data.imported : 0;
    const skipped = typeof result.data.skipped === "number" ? result.data.skipped : 0;
    setDone(
      skipped > 0
        ? `Imported ${imported} complaints. Skipped ${skipped} rows that were invalid or already on the desk.`
        : `Imported ${imported} complaints.`,
    );
    setPreview(null);
  }

  return (
    <div className="grid gap-4">
      <Alert message={error} />
      {done ? <p className="rounded-md border border-forest/30 bg-white px-3 py-2 text-sm">{done}</p> : null}
      <div className="flex flex-wrap gap-2">
        <a className="btn" href="/api/cases/import/template?format=csv">
          Download CSV template
        </a>
        <a className="btn-brass" href="/api/cases/import/template?format=xlsx">
          Download Excel template
        </a>
      </div>
      <label className="field">
        <span>Spreadsheet</span>
        <input
          className="input"
          type="file"
          accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => {
            const next = event.target.files?.[0] ?? null;
            setFile(next);
            setPreview(null);
            setDone(null);
            if (next) void runPreview(next);
          }}
        />
      </label>
      {preview ? (
        <section className="card grid gap-4 p-4">
          <div>
            <h2 className="font-serif text-2xl">Check the columns</h2>
            <p className="text-sm text-ink/70">
              {preview.rowCount} rows read. {preview.validCount} look complete. {preview.invalid.length} need a fix. {preview.duplicates.length} look like duplicates. {preview.importableCount} would be imported if you skip the rest.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {IMPORT_FIELDS.map((field: ImportField) => (
              <label className="field" key={field}>
                <span>{FIELD_LABEL[field]}</span>
                <select
                  className="input"
                  value={mapping[field] ?? ""}
                  onChange={(event) => {
                    const next = { ...mapping };
                    if (event.target.value === "") delete next[field];
                    else next[field] = Number(event.target.value);
                    setMapping(next);
                  }}
                >
                  <option value="">Not in this file</option>
                  {preview.headers.map((header, index) => (
                    <option key={`${header}-${index}`} value={index}>
                      {header || `Column ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button
            className="btn"
            type="button"
            disabled={pending || !file}
            onClick={() => file && void runPreview(file, mapping)}
          >
            Check again with this mapping
          </button>
          {preview.missing.length > 0 ? (
            <p className="text-sm text-overdue">Map these columns before importing: {preview.missing.join(", ")}.</p>
          ) : null}
          <ProblemList title="Rows that cannot be imported" items={preview.invalid} />
          <ProblemList title="Duplicates" items={preview.duplicates} />
          {preview.sample.length > 0 ? (
            <div>
              <h3 className="font-semibold">First new rows that can be imported</h3>
              <ul className="mt-2 grid gap-1 text-sm">
                {preview.sample.map((row) => (
                  <li key={row.rowNumber}>
                    Row {row.rowNumber}: {row.ref || "reference assigned on import"} · {row.complainantName} against {row.respondentName} · {row.receivedOn}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <fieldset className="grid gap-2 text-sm">
            <legend className="font-medium">If a row is invalid or already on the desk</legend>
            <label className="flex gap-2">
              <input type="radio" name="policy" checked={policy === "reject"} onChange={() => setPolicy("reject")} />
              Import nothing until every row is new and valid
            </label>
            <label className="flex gap-2">
              <input type="radio" name="policy" checked={policy === "skip"} onChange={() => setPolicy("skip")} />
              Skip those rows and import the rest. The skipped rows stay listed above.
            </label>
          </fieldset>
          <button className="btn" type="button" disabled={pending || blocked} onClick={() => void onCommit()}>
            {pending ? "Working…" : "Import these complaints"}
          </button>
        </section>
      ) : null}
    </div>
  );
}

function ProblemList({ title, items }: { title: string; items: Problem[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-2 grid max-h-64 gap-1 overflow-auto text-sm">
        {items.map((item, index) => (
          <li key={`${item.rowNumber}-${index}`}>
            Row {item.rowNumber}: {item.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}
