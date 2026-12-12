export async function postJson(
  url: string,
  body: unknown,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok) {
      const error = data && typeof data.error === "string" ? data.error : "That did not work. Try again.";
      return { ok: false, error };
    }
    return { ok: true, data: data ?? {} };
  } catch {
    return { ok: false, error: "Could not reach the server. Check your connection and try again." };
  }
}
