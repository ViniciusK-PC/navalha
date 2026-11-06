import { LinkIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/web/components/ui/card";
import { accentStyle } from "@/shared/color";
import { apiServer } from "@/web/api/server";
import { getSessionUser } from "@/web/lib/session";
import { CreateAccountForm } from "@/web/features/portal/components/portal-forms";

export const metadata: Metadata = { title: "Criar minha conta" };
export const dynamic = "force-dynamic";

export default async function CreateClientAccountPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await searchParams;
  const page = await apiServer.portal.getCreateAccountPage(t);
  if (!page) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
        <LinkIcon className="size-8 text-muted-foreground" />
        <h1 className="text-2xl font-semibold">Link inválido</h1>
        <p className="text-sm text-muted-foreground">Use o link que você recebeu ao agendar.</p>
      </div>
    );
  }
  const user = await getSessionUser();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10" style={accentStyle(page.accentColor)}>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{page.hasAccount ? "Você já tem uma conta" : `Olá, ${page.clientFirstName}!`}</CardTitle>
          <CardDescription>
            {page.hasAccount
              ? `Seu cadastro na ${page.organizationName} já está ligado a uma conta.`
              : `Crie sua conta na ${page.organizationName} para agendar de novo com um toque, ver seu histórico e o cartão fidelidade.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {page.hasAccount ? (
            <Link href="/entrar?redirect=/cliente" className="text-sm font-medium text-accent-text hover:underline">
              Entrar na minha conta
            </Link>
          ) : (
            <CreateAccountForm token={t} loggedInAs={user?.email ?? null} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
