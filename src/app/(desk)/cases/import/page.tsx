import { ImportForm } from "@/components/import-form";

export default function ImportPage() {
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="font-serif text-4xl">Import spreadsheet</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-ink/75">
          Upload up to 2,000 complaints from a CSV or Excel file. Check the column mapping and the row list before anything is saved. A failed import leaves the desk unchanged.
        </p>
      </div>
      <ImportForm />
    </div>
  );
}
