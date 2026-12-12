import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { ensureReady } from "@/lib/ready";
import { currentOfficer } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function DeskLayout({ children }: { children: React.ReactNode }) {
  const officer = await currentOfficer();
  if (!officer) redirect("/login");
  await ensureReady();
  return <Shell officer={officer}>{children}</Shell>;
}
