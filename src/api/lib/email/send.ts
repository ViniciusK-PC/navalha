import "server-only";
import { eq } from "drizzle-orm";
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
 * Registra o e-mail na caixa de saída (tabela `email_outbox`) e, se `RESEND_API_KEY` estiver
 * configurada, envia de verdade pelo Resend.
 * Sem a chave (ex.: no computador), o e-mail só fica na caixa: abra /dev/emails para ver e clicar nos links.
 * Se o envio falhar, o erro vai para o log e a caixa guarda o e-mail sem data de envio — nunca derruba a operação.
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
  const html = renderHtml(message);

  const [saved] = await db
    .insert(emailOutbox)
    .values({ toEmail: message.to, subject: message.subject, template: message.template, text, html })
    .returning({ id: emailOutbox.id });

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (apiKey && saved) {
    const delivered = await deliverWithResend(apiKey, { to: message.to, subject: message.subject, html, text });
    if (delivered) {
      await db.update(emailOutbox).set({ provider: "resend", sentAt: new Date() }).where(eq(emailOutbox.id, saved.id));
    }
  } else if (process.env.NODE_ENV !== "production") {
    console.info(`[e-mail] Para ${message.to}: ${message.subject}${message.action ? ` → ${message.action.url}` : ""}`);
  }
}

/** Remetente: `EMAIL_FROM` (ex.: "Navalha <ola@seudominio.com.br>"). O padrão do Resend só serve para testes. */
function senderAddress(): string {
  return process.env.EMAIL_FROM?.trim() || "Navalha <onboarding@resend.dev>";
}

async function deliverWithResend(
  apiKey: string,
  mail: { to: string; subject: string; html: string; text: string },
): Promise<boolean> {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: senderAddress(),
        to: [mail.to],
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        ...(process.env.EMAIL_REPLY_TO?.trim() ? { reply_to: process.env.EMAIL_REPLY_TO.trim() } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error(`[e-mail] Resend recusou o envio (${response.status}): ${detail.slice(0, 300)}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[e-mail] Não foi possível falar com o Resend:", error instanceof Error ? error.message : error);
    return false;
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
