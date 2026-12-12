import Link from "next/link";
import { notFound } from "next/navigation";
import { TemplateEditor } from "@/components/template-editor";
import { MERGE_FIELDS } from "@/domain/merge";
import { getTemplate } from "@/lib/settings";
import { ensureReady } from "@/lib/ready";

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await ensureReady();
  const template = await getTemplate(id);
  if (!template) notFound();
  return (
    <div className="grid gap-4">
      <div>
        <Link href="/templates" className="text-sm text-forest">
          All templates
        </Link>
        <h1 className="mt-2 font-serif text-4xl">{template.name}</h1>
        <p className="mt-1 text-sm text-ink/70">{template.description}</p>
      </div>
      <div className="card p-4 sm:p-6">
        <TemplateEditor id={template.id} subject={template.subject} body={template.body} customized={template.customized} />
      </div>
      <aside className="text-sm text-ink/70">
        <p className="font-medium text-ink">Merge fields</p>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {MERGE_FIELDS.map((field) => (
            <li key={field.key}>
              <code className="text-forest">{`{{${field.key}}}`}</code> — {field.hint}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
