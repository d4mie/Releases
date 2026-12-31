import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOfficer, loginOfficer } from "./auth";
import { listActivity, recordActivity, safeDetail } from "./activity";
import { sendSignInAlert } from "./activity-webhook";
import { resetDatabaseForTests, sql } from "./db";
import { GET as activityRoute } from "@/app/api/activity/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";

beforeEach(async () => {
  await resetDatabaseForTests();
  delete process.env.DESK_ACTIVITY_WEBHOOK_SECRET;
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.DESK_ACTIVITY_WEBHOOK_SECRET;
});

async function officer() {
  const created = await createOfficer({
    email: "ada@example.test",
    name: "Ada Desk",
    password: "sample-password-1",
    firstAccount: true,
  });
  if (!created.ok) throw new Error(created.error);
  return created.officer;
}

describe("activity log", () => {
  it("records a failed sign-in without the password", async () => {
    await officer();
    const response = await loginRoute(
      new Request("http://desk.test/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" },
        body: JSON.stringify({ email: "ada@example.test", password: "wrong-password-value" }),
      }),
    );
    expect(response.status).toBe(401);
    const rows = await sql<{ detail: string; actor_email: string }>("select detail, actor_email from activity_events");
    const blob = JSON.stringify(rows);
    expect(blob).not.toContain("wrong-password-value");
    expect(rows.some((row) => row.actor_email === "ada@example.test")).toBe(true);
  });

  it("strips a secret value out of a log detail", async () => {
    process.env.DESK_ACTIVITY_WEBHOOK_SECRET = "super-secret-sender-key";
    expect(safeDetail("failed with super-secret-sender-key")).not.toContain("super-secret-sender-key");
    await recordActivity({ kind: "note", detail: "password was sample-password-1" });
    const listed = await listActivity();
    expect(listed.events[0]?.detail).toBe("Details withheld.");
  });

  it("refuses the activity list when nobody is signed in", async () => {
    const response = await activityRoute(new Request("http://desk.test/api/activity"));
    expect(response.status).toBe(401);
  });

  it("skips the webhook when the secret is missing and still signs in", async () => {
    await officer();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const session = await loginOfficer("ada@example.test", "sample-password-1");
    expect(session.ok).toBe(true);
    await sendSignInAlert({
      event: "sign_in",
      name: "Ada Desk",
      email: "ada@example.test",
      at: "2026-12-31T10:00:00.000Z",
      alertKey: "sign_in:test:1",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    const listed = await listActivity();
    expect(listed.events.some((event) => event.kind === "alert_skipped")).toBe(true);
  });

  it("still signs in when the webhook fails or times out", async () => {
    await officer();
    process.env.DESK_ACTIVITY_WEBHOOK_SECRET = "sender-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("timeout");
      }),
    );
    const response = await loginRoute(
      new Request("http://desk.test/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" },
        body: JSON.stringify({ email: "ada@example.test", password: "sample-password-1" }),
      }),
    );
    expect(response.status).toBe(200);
    const listed = await listActivity();
    expect(listed.events.some((event) => event.kind === "sign_in")).toBe(true);
    expect(listed.events.some((event) => event.kind === "alert_failed")).toBe(true);
    const blob = JSON.stringify(listed.events);
    expect(blob).not.toContain("sender-key");
  });

  it("does not send a second alert for the same sign-in", async () => {
    process.env.DESK_ACTIVITY_WEBHOOK_SECRET = "sender-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const alert = {
      event: "sign_in" as const,
      name: "Ada Desk",
      email: "ada@example.test",
      at: "2026-12-31T10:00:00.000Z",
      alertKey: "sign_in:same",
    };
    await sendSignInAlert(alert);
    await sendSignInAlert(alert);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
