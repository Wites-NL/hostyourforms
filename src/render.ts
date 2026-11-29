import type { FormConfig } from "./config.js";
import { sanitizeHeader } from "./mail.js";
import { isInternalField, type Submission } from "./submission.js";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Replace {{name}} with field values. `{{_form}}` is the form's title, or its id when it has none. */
export function interpolate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
}

/** What `{{_form}}` stands for. */
export function formLabel(form: FormConfig, formId: string): string {
  return form.title ?? formId;
}

export function renderSubject(form: FormConfig, formId: string, sub: Submission): string {
  const name = formLabel(form, formId);
  return sanitizeHeader(interpolate(form.subject, { ...sub.fields, _form: name }), 200) || `Formulier ${name}`;
}

function visibleFields(form: FormConfig, sub: Submission): [string, string][] {
  return Object.entries(sub.fields).filter(([k]) => !isInternalField(k, form));
}

const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const color = { bg: "#f4f4f5", panel: "#ffffff", line: "#e4e4e7", ink: "#171717", muted: "#5c5c5c", soft: "#8a8a8a", button: "#0f3528" };

function formatReceived(d: Date): string {
  try {
    return new Intl.DateTimeFormat("nl-NL", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Amsterdam" }).format(d);
  } catch {
    return d.toISOString();
  }
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function renderNotification(
  form: FormConfig,
  formId: string,
  sub: Submission,
  meta: { origin?: string; receivedAt: Date; replyTo?: string },
): { text: string; html: string } {
  const fields = visibleFields(form, sub);
  const name = formLabel(form, formId);
  const when = formatReceived(meta.receivedAt);

  const text = [
    `Nieuw bericht via formulier "${name}"`,
    "",
    ...fields.map(([k, v]) => `${k}:\n${v}\n`),
    ...(sub.files.length ? [`Bijlagen: ${sub.files.map((f) => f.name).join(", ")}`, ""] : []),
    "--",
    `Ontvangen: ${when}`,
    ...(meta.origin ? [`Website: ${meta.origin}`] : []),
  ].join("\n");

  const fieldRows = fields
    .map(
      ([k, v], i) =>
        `<tr><td style="padding:${i === 0 ? "0" : "16px"} 0 16px;border-bottom:1px solid ${color.line}">` +
        `<div style="margin:0 0 4px;font:600 12px/1.4 ${font};color:${color.muted};text-transform:uppercase;letter-spacing:.04em">${escapeHtml(k)}</div>` +
        `<div style="font:15px/1.6 ${font};color:${color.ink};white-space:pre-wrap;word-break:break-word">${v ? escapeHtml(v) : `<span style="color:${color.soft}">(leeg)</span>`}</div>` +
        `</td></tr>`,
    )
    .join("");

  const filesBlock = sub.files.length
    ? `<tr><td style="padding:16px 0;border-bottom:1px solid ${color.line}">` +
      `<div style="margin:0 0 6px;font:600 12px/1.4 ${font};color:${color.muted};text-transform:uppercase;letter-spacing:.04em">Bijlagen</div>` +
      sub.files
        .map(
          (f) =>
            `<div style="font:14px/1.7 ${font};color:${color.ink}">📎 ${escapeHtml(f.name)} <span style="color:${color.soft}">· ${formatSize(f.size)}</span></div>`,
        )
        .join("") +
      `</td></tr>`
    : "";

  const subject = renderSubject(form, formId, sub);
  const reply = meta.replyTo
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0"><tr>` +
      `<td style="border-radius:10px;background:${color.button}">` +
      `<a href="mailto:${escapeHtml(encodeURIComponent(meta.replyTo).replace(/%40/g, "@"))}?subject=${escapeHtml(encodeURIComponent(`Re: ${subject}`))}" style="display:inline-block;padding:12px 22px;font:600 14px/1 ${font};color:#ffffff;text-decoration:none;border-radius:10px">Beantwoorden</a>` +
      `</td></tr></table>`
    : "";

  const metaLine = [`Ontvangen op ${escapeHtml(when)}`, ...(meta.origin ? [`via ${escapeHtml(meta.origin)}`] : [])].join(" ");

  const html = `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${color.bg};-webkit-text-size-adjust:100%">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${color.bg}">
  <tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
      <tr><td style="background:${color.panel};border:1px solid ${color.line};border-radius:16px;padding:28px">
        <div style="margin:0 0 4px;font:600 12px/1.4 ${font};color:${color.muted};text-transform:uppercase;letter-spacing:.04em">Nieuw bericht</div>
        <h1 style="margin:0 0 6px;font:600 21px/1.3 ${font};color:${color.ink};letter-spacing:-.01em">${escapeHtml(name)}</h1>
        <p style="margin:0 0 24px;font:13px/1.5 ${font};color:${color.muted}">${metaLine}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${fieldRows}${filesBlock}</table>
        ${reply}
      </td></tr>
      <tr><td style="padding:16px 4px 0;font:12px/1.5 ${font};color:${color.soft}">Verstuurd via HostYourForms.</td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  return { text, html };
}
