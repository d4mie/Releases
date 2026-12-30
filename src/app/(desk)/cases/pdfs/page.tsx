import { PdfUpload } from "@/components/pdf-upload";
import { pdfAiProvider } from "@/lib/pdf-ai";

export default function PdfUploadPage() {
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="font-serif text-4xl">Upload PDFs</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-ink/75">
          Drop one complaint PDF or a batch of up to 60. Check each extracted field and summary before anything is saved. The original PDF stays on the case.
        </p>
      </div>
      <PdfUpload provider={pdfAiProvider()} />
    </div>
  );
}
