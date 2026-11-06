import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/web/components/ui/button";
import { ResetPasswordForm } from "@/web/features/auth/components/password-recovery-forms";

export const metadata: Metadata = { title: "Redefinir senha" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Link inválido</h1>
        <p className="mt-2 mb-6 text-sm text-muted-foreground">
          Este link de redefinição está incompleto. Peça um novo link para continuar.
        </p>
        <Button asChild>
          <Link href="/recuperar-senha">Pedir novo link</Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Crie uma nova senha</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        Use pelo menos 8 caracteres, com letras e números.
      </p>
      <ResetPasswordForm token={token} />
    </div>
  );
}
