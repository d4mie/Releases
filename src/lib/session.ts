import { cookies } from "next/headers";
import { officerFromToken, type Officer } from "./auth";

export async function currentOfficer(): Promise<Officer | null> {
  const jar = await cookies();
  return officerFromToken(jar.get("desk_session")?.value ?? null);
}
