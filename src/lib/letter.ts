import { escapeHtml } from "./http";
import type { DeskSettings } from "./settings";

export function letterHtml(input: { settings: DeskSettings; subject: string; body: string; ref: string }): string {
  const { settings, subject, body, ref } = input;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(ref)} — ${escapeHtml(subject)}</title>
  <style>
    body { margin: 0; background: #f4f0e6; color: #1c1915; font-family: Georgia, "Times New Roman", serif; }
    .sheet { max-width: 760px; margin: 24px auto; background: white; padding: 48px 56px; }
    .kicker { letter-spacing: 0.14em; text-transform: uppercase; font-size: 12px; color: #1e4d3a; font-family: "Source Sans 3", sans-serif; }
    .rule { height: 3px; background: #1e4d3a; margin: 12px 0 8px; }
    .brass { height: 1px; background: #8d6b34; margin-bottom: 20px; }
    .meta { font-family: "Source Sans 3", sans-serif; font-size: 13px; color: #3d3426; }
    h1 { font-size: 22px; line-height: 1.35; margin: 0 0 16px; }
    pre { white-space: pre-wrap; font-family: Georgia, serif; font-size: 15px; line-height: 1.6; margin: 0; }
    .screen { font-family: "Source Sans 3", sans-serif; margin-bottom: 16px; }
    .warn { background: #fbf6ea; border: 1px solid #e3dac8; padding: 8px 10px; font-size: 13px; }
    button { background: #1e4d3a; color: white; border: 0; border-radius: 6px; padding: 8px 14px; font-weight: 600; }
    @media print {
      body { background: white; }
      .sheet { margin: 0; max-width: none; padding: 0; }
      .screen { display: none; }
    }
    @page { margin: 18mm; }
  </style>
</head>
<body>
  <article class="sheet">
    <div class="screen">
      <p class="warn">The letterhead is the text you set in the desk. It is not an official crest. Use your browser’s print dialog and choose “Save as PDF” for a physical letter.</p>
      <button type="button" onclick="window.print()">Print or save as PDF</button>
    </div>
    <p class="kicker">${escapeHtml(settings.officeName)}</p>
    <div class="rule"></div>
    <div class="brass"></div>
    <p class="meta">${escapeHtml(settings.officeAddress)}<br/>${escapeHtml(settings.officePhone)} · ${escapeHtml(settings.officeEmail)}</p>
    <h1>${escapeHtml(subject)}</h1>
    <pre>${escapeHtml(body)}</pre>
  </article>
</body>
</html>`;
}
