import Link from "next/link";
import { listTemplates } from "@/lib/settings";
import { ensureReady } from "@/lib/ready";

export default async function TemplatesPage() {
  await ensureReady();
  const templates = await listTemplates();
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="font-serif text-4xl">Templates</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-ink/75">
          Every letter starts as placeholder wording. Edit it, save it, and the drafts on each case use your version. Reset puts the starter back.
        </p>
      </div>
      <ul className="grid gap-3">
        {templates.map((template) => (
          <li key={template.id}>
            <Link href={`/templates/${template.id}`} className="card block p-4 hover:border-forest">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{template.name}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${template.customized ? "bg-forest-soft text-forest-deep" : "bg-amber-100 text-due"}`}>
                  {template.customized ? "Edited" : "Starter placeholder"}
                </span>
              </span>
              <span className="mt-1 block text-sm text-ink/70">{template.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
