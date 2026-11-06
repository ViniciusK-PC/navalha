import "server-only";
import { getDb } from "@/api/db";
import { emailOutbox } from "@/api/db/schema";

type EmailMessage = {
  to: string;
  subject: string;
  template: string;
  /** Parágrafos do corpo (texto simples). */
  paragraphs: string[];
  action?: { label: string; url: string };
  footer?: string;
};

/**
 * Registra o e-mail na caixa de saída.
 * Em desenvolvimento, abra /dev/emails para ver e clicar nos links.
 * Para envio real, plugar um provedor (Resend/SMTP) que leia esta tabela.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const db = await getDb();
  const text = [
    ...message.paragraphs,
    message.action ? `${message.action.label}: ${message.action.url}` : "",
    message.footer ?? "",
  ]
    .filter(Boolean)
    .join("\n\n");

  await db.insert(emailOutbox).values({
    toEmail: message.to,
    subject: message.subject,
    template: message.template,
    text,
    html: renderHtml(message),
  });

  if (process.env.NODE_ENV !== "production") {
    console.info(`[e-mail] Para ${message.to}: ${message.subject}${message.action ? ` → ${message.action.url}` : ""}`);
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function renderHtml(message: EmailMessage): string {
  const paragraphs = message.paragraphs
    .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#18181b">${escapeHtml(p)}</p>`)
    .join("");
  const button = message.action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(message.action.url)}" style="display:inline-block;background:#d4a64a;color:#18181b;font-weight:600;text-decoration:none;padding:12px 20px;border-radius:10px">${escapeHtml(message.action.label)}</a></p>
       <p style="margin:0 0 16px;font-size:12px;color:#5c5650">Se o botão não funcionar, copie e cole este endereço no navegador:<br>${escapeHtml(message.action.url)}</p>`
    : "";
  const footer = message.footer
    ? `<p style="margin:24px 0 0;font-size:12px;color:#5c5650">${escapeHtml(message.footer)}</p>`
    : "";
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#faf7f2;font-family:Inter,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px">
    <div style="font-family:Georgia,serif;font-size:24px;color:#18181b;margin-bottom:24px">Navalha</div>
    <div style="background:#fff;border:1px solid #e8e2d9;border-radius:14px;padding:28px">${paragraphs}${button}${footer}</div>
  </div></body></html>`;
}
