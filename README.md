# Complaints Desk

A working file for a staff member on the consumer complaints desk. It sits beside the government portal: complaint details are pasted in by hand, and drafted replies are copied back out. It does not connect to the portal.

Starter letters are placeholders. Edit and save them in the app before they are used as real correspondence. The letterhead is plain text you set yourself.

## Sign in

On the first visit, the officer enters the one-time setup code, her own email, and a password she chooses (at least 10 characters). After that account exists, the create screen closes and later sign-in is email and password only. Add a colleague from Settings. Everyone who can sign in sees the same files.

Sample cases are fictional and labelled **sample**. Remove them from Today when real work starts.

Cases can be added one at a time, from uploaded complaint PDFs, or imported from a CSV, `.xlsx`, or `.xls` spreadsheet of up to 2,000 rows. Download the template from Import spreadsheet, check the column mapping and the row list, then import. A failed import saves nothing.

## What the desk tracks

1. Preliminary assessment: within mandate, or close and redirect.
2. Acknowledgement to the complainant.
3. Complaint to the respondent, by email or by physical letter if there is no email. That starts a 7-day clock.
4. If nothing comes back, a reminder that gives 5 more days.
5. If there is still nothing, referral to Legal for a summons.
6. If the respondent will resolve or has resolved, that goes to the complainant to confirm, then the file closes.
7. If the respondent disputes it, or the resolution is not satisfactory, the reply goes to the complainant, the complainant's answer goes back for a final response, and if they still disagree the desk invites both sides to mediation.

Deadlines use the date you log, in Africa/Lagos. Calendar days are the default. Working days, which skip weekends and the editable public-holiday list, can be turned on in Settings. A clock already on a file stays as it was logged. Islamic holiday dates follow Federal Government announcements; provisional ones should be edited when the gazette is published.

## Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection. Hosting sets this when the app is published. Leave it unset locally; the app then uses a private file database (`.pglite/`). |
| `OPENAI_API_KEY` | Optional. Turns on the advisory mandate check, reply classification, draft polishing, and PDF field reading. Those features send the complaint text or the draft to OpenAI. Without a key, the desk shows a checklist and a keyword hint, and PDF fields come from the form labels. |
| `GEMINI_API_KEY` | Optional. If set, PDF upload uses Gemini instead of OpenAI, including for scanned PDFs. Complaint text is sent to Google. |
| `OPENAI_MODEL` | Optional. Defaults to `gpt-4o-mini`. |
| `COMPLAINTS_DESK_SETUP_CODE_NEW` | Required to create the first account. Hosting supplies it. It is not stored in the source. After the first account exists, the code is no longer used. The earlier setup-code name is no longer read. |
| `DESK_ACTIVITY_WEBHOOK_SECRET` | Optional. Sender key for the sign-in alert webhook. If it is missing, sign-in still works and the activity log records that the alert was skipped. |

Do not put complainant records or passwords in the source tree. AI calls, when the key is set, send the complaint text or the draft to OpenAI. The result is labelled advisory and is not legal advice. It does not move the file.

Supabase was not used: this environment had no Supabase project credentials. Accounts and cases live in the app database instead.

## Scripts

```bash
npm test
npm run typecheck
npm run dev
```
