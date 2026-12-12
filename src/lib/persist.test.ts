import { beforeEach, describe, expect, it } from "vitest";
import { createOfficer } from "./auth";
import { applyAction, createCase, getCase } from "./cases";
import { resetDatabaseForTests, sql, withTransaction } from "./db";

const TODAY = "2026-12-12";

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

async function opened() {
  const who = await officer();
  const created = await createCase(
    who,
    {
      complainantName: "Test Complainant",
      complainantEmail: "",
      complainantPhone: "",
      complainantAddress: "",
      respondentName: "Test Respondent Ltd",
      respondentEmail: "reply@example.test",
      respondentAddress: "1 Test Road",
      summary: "A fictional complaint used only by the test suite.",
      sector: "Other",
      receivedOn: "2026-12-01",
      note: "",
    },
    TODAY,
  );
  if (!created.ok) throw new Error(created.error);
  return { who, id: created.id };
}

async function eventCount(caseId: string): Promise<number> {
  const rows = await sql<{ count: string }>("select count(*)::text as count from case_events where case_id = $1", [
    caseId,
  ]);
  return Number(rows[0]?.count ?? 0);
}

beforeEach(async () => {
  await resetDatabaseForTests();
});

describe("guard: guardPersist", () => {
  it("writes nothing when the step is not allowed from this stage", async () => {
    const { who, id } = await opened();
    const before = await eventCount(id);
    const result = await applyAction(
      id,
      who,
      { action: "refer_to_legal", actionDate: TODAY, channel: null, reason: "" },
      TODAY,
    );
    const after = await getCase(id);
    expect(result).toEqual({ ok: false, error: "That step does not follow from where this file is." });
    expect(after?.file.stage).toBe("received");
    expect(await eventCount(id)).toBe(before);
  });

  it("does not move the file or add an event when a reminder is logged before the 7 days are due", async () => {
    const { who, id } = await opened();
    const acknowledged = await applyAction(
      id,
      who,
      { action: "send_acknowledgement", actionDate: "2026-12-01", channel: "portal", reason: "" },
      TODAY,
    );
    expect(acknowledged.ok).toBe(true);
    const sent = await applyAction(
      id,
      who,
      { action: "send_to_respondent", actionDate: "2026-12-01", channel: "email", reason: "" },
      TODAY,
    );
    expect(sent.ok).toBe(true);
    const before = await getCase(id);
    const early = await applyAction(
      id,
      who,
      { action: "send_reminder", actionDate: "2026-12-07", channel: "email", reason: "" },
      TODAY,
    );
    const after = await getCase(id);
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.error).toContain("2026-12-08");
    expect(after?.file.stage).toBe("with_respondent");
    expect(after?.file.deadlineOn).toBe(before?.file.deadlineOn);
    expect(after?.events).toHaveLength(before?.events.length ?? 0);
  });
});

describe("a successful step saves the stage and the timeline together", () => {
  it("records the acknowledgement on the file and on the timeline", async () => {
    const { who, id } = await opened();
    const result = await applyAction(
      id,
      who,
      { action: "send_acknowledgement", actionDate: "2026-12-02", channel: "portal", reason: "" },
      TODAY,
    );
    const file = await getCase(id);
    expect(result).toMatchObject({ ok: true, stage: "acknowledged" });
    expect(file?.file.stage).toBe("acknowledged");
    expect(file?.events.map((event) => event.action)).toEqual(["opened", "send_acknowledgement"]);
  });
});

describe("guard: atomic write", () => {
  it("rolls the insert back when a later write throws", async () => {
    const before = await sql<{ count: string }>("select count(*)::text as count from officers");
    await expect(
      withTransaction(async (query) => {
        await query(
          `insert into officers (email, name, title, password_hash) values ($1, $2, $3, $4)`,
          ["rollback@example.test", "Rollback", "Officer", "not-a-real-hash"],
        );
        throw new Error("second write failed");
      }),
    ).rejects.toThrow(/second write failed/);
    const after = await sql<{ count: string }>("select count(*)::text as count from officers");
    expect(after[0]?.count).toBe(before[0]?.count);
  });
});
