import { ACTIVITY_WEBHOOK_SECRET_NAME, ACTIVITY_WEBHOOK_URL } from "./activity-config";
import { recordActivity } from "./activity";

export type SignInAlert = {
  event: "sign_in" | "first_account_created";
  name: string;
  email: string;
  at: string;
  alertKey: string;
};

export async function sendSignInAlert(alert: SignInAlert): Promise<void> {
  const claimed = await recordActivity({
    kind: "alert_claimed",
    actorName: alert.name,
    actorEmail: alert.email,
    detail: alert.event,
    alertKey: alert.alertKey,
  });
  if (!claimed) return;

  const secret = process.env[ACTIVITY_WEBHOOK_SECRET_NAME]?.trim() ?? "";
  if (secret === "") {
    await recordActivity({
      kind: "alert_skipped",
      actorName: alert.name,
      actorEmail: alert.email,
      detail: "Sign-in alert was not sent because the webhook secret is not set.",
    });
    return;
  }

  try {
    const response = await fetch(ACTIVITY_WEBHOOK_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        event: alert.event,
        name: alert.name,
        email: alert.email,
        at: alert.at,
      }),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) {
      await recordActivity({
        kind: "alert_failed",
        actorName: alert.name,
        actorEmail: alert.email,
        detail: `Sign-in alert failed with status ${response.status}.`,
      });
    } else {
      await recordActivity({
        kind: "alert_sent",
        actorName: alert.name,
        actorEmail: alert.email,
        detail: alert.event,
      });
    }
  } catch {
    await recordActivity({
      kind: "alert_failed",
      actorName: alert.name,
      actorEmail: alert.email,
      detail: "Sign-in alert failed or timed out.",
    });
  }
}

export function queueSignInAlert(alert: SignInAlert): void {
  void sendSignInAlert(alert).catch(() => undefined);
}
