import { seedSamplesIfEmpty } from "./seed";
import { ensureDeskContent } from "./settings";

let pending: Promise<void> | null = null;

async function prepare(): Promise<void> {
  await ensureDeskContent();
  await seedSamplesIfEmpty();
}

export function ensureReady(): Promise<void> {
  pending ??= prepare().catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}
