import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Inbox } from "lucide-react";
import { EmptyState } from "@/web/components/common/empty-state";
import { Logo } from "@/web/components/common/logo";
import { apiServer } from "@/web/api/server";
import { formatDateTime } from "@/shared/format";

export const metadata: Metadata = { title: "Caixa de e-mails de teste" };
export const dynamic = "force-dynamic";

// Só existe em desenvolvimento: mostra os e-mails que o sistema "enviou".
// Em produção, só com NAVALHA_EMAILS_DE_TESTE=1 (para rodar os testes contra o build local; nunca no ar).
export default async function DevEmailsPage() {
  if (process.env.NODE_ENV === "production" && process.env.NAVALHA_EMAILS_DE_TESTE !== "1") notFound();

  const emails = await apiServer.dev.listTestEmails();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Logo />
      <h1 className="mt-6 text-2xl font-semibold">Caixa de e-mails de teste</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        Enquanto o sistema roda no seu computador, os e-mails não saem de verdade: eles aparecem aqui. Clique no
        botão dentro do e-mail para continuar o fluxo.
      </p>
      {emails.length === 0 ? (
        <EmptyState icon={Inbox} title="Nenhum e-mail ainda" description="Crie uma conta ou peça uma nova senha para ver os e-mails aqui." />
      ) : (
        <div className="grid gap-4">
          {emails.map((email) => (
            <details key={email.id} className="group rounded-[14px] border bg-card" open={email === emails[0]}>
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-4">
                <span className="font-medium">{email.subject}</span>
                <span className="text-xs text-muted-foreground">
                  Para {email.toEmail} · {formatDateTime(email.createdAt)}
                </span>
              </summary>
              <iframe
                title={email.subject}
                srcDoc={email.html}
                sandbox="allow-top-navigation-by-user-activation allow-popups"
                className="h-[520px] w-full rounded-b-[14px] border-t bg-white"
              />
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
