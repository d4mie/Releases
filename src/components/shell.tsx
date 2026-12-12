import Link from "next/link";
import type { Officer } from "@/lib/auth";
import { DeskNav } from "./desk-nav";

const LINKS = [
  { href: "/", label: "Today" },
  { href: "/cases", label: "Cases" },
  { href: "/templates", label: "Templates" },
  { href: "/reports", label: "Reports" },
  { href: "/settings", label: "Settings" },
];

export function Shell({ officer, children }: { officer: Officer; children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-black/20 bg-forest-deep text-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4">
          <Link href="/" className="mr-auto">
            <p className="font-serif text-2xl leading-none">Complaints Desk</p>
            <p className="mt-1 text-xs uppercase tracking-[0.16em] text-paper/70">Consumer complaints · working file</p>
          </Link>
          <p className="text-sm text-paper/80">{officer.name}</p>
          <form action="/api/auth/logout" method="post">
            <button className="rounded-full border border-white/20 px-3 py-1 text-sm text-paper hover:bg-white/10" type="submit">
              Sign out
            </button>
          </form>
        </div>
        <DeskNav links={LINKS} />
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-6">
        {children}
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs leading-5 text-ink/60">
        A working file for an officer. It does not connect to the government portal. Starter letters are placeholders, and the letterhead is one you fill in. Nothing here is a decision of the Commission.
      </footer>
    </div>
  );
}
