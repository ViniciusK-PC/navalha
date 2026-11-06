import type { Metadata } from "next";
import Link from "next/link";
import { LinkIcon } from "lucide-react";
import { AcceptInviteButton, CreateAccountFromInvite, SignOutToSwitchButton } from "@/web/features/auth/components/invite-forms";
import { Button } from "@/web/components/ui/button";
import { apiServer } from "@/web/api/server";
import { getSessionUser } from "@/web/lib/session";
import { roleLabels } from "@/shared/i18n/pt-BR";

export const metadata: Metadata = { title: "Convite" };
export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await apiServer.auth.getInvitationPage(token);

  if (!invite) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-destructive-soft text-destructive">
          <LinkIcon className="size-6" aria-hidden />
        </div>
        <h1 className="text-2xl font-semibold">Convite inválido ou expirado</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Peça para o responsável pela barbearia enviar um novo convite.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link href="/entrar">Ir para o login</Link>
        </Button>
      </div>
    );
  }

  const user = await getSessionUser();

  return (
    <div>
      <p className="text-sm font-medium text-accent-text">Convite</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Faça parte da equipe da {invite.organizationName}</h1>
      <p className="mt-2 mb-6 text-sm text-muted-foreground">
        Você foi convidado para acessar o Navalha como <strong>{roleLabels[invite.role]}</strong>.
      </p>

      {user ? (
        user.email === invite.invitedEmail ? (
          <AcceptInviteButton token={token} />
        ) : (
          <div className="grid gap-3 rounded-[10px] border bg-card p-4 text-sm">
            <p>
              Você está conectado como <strong>{user.email}</strong>, mas o convite foi enviado para{" "}
              <strong>{invite.invitedEmail}</strong>.
            </p>
            <SignOutToSwitchButton email={invite.invitedEmail} />
          </div>
        )
      ) : invite.hasAccount ? (
        <div className="grid gap-3">
          <p className="text-sm">
            Já existe uma conta com <strong>{invite.invitedEmail}</strong>. Entre com sua senha para aceitar.
          </p>
          <Button asChild size="lg">
            <Link href={`/entrar?redirect=${encodeURIComponent(`/convite/${token}`)}`}>Entrar para aceitar</Link>
          </Button>
        </div>
      ) : (
        <CreateAccountFromInvite token={token} email={invite.invitedEmail} defaultName={invite.staffName} />
      )}
    </div>
  );
}
