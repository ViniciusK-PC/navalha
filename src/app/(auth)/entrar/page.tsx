import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { getSessionUser } from "@/web/lib/session";
import { LoginForm } from "@/web/features/auth/components/login-form";

export const metadata: Metadata = { title: "Entrar" };

const notices: Record<string, { tone: "success" | "error"; text: string }> = {
  "senha-redefinida": { tone: "success", text: "Senha redefinida! Entre com a nova senha." },
  "link-invalido": { tone: "error", text: "Este link expirou ou já foi usado. Peça um novo." },
  "sem-barbearia": { tone: "error", text: "Sua conta não está ligada a nenhuma barbearia ativa." },
  "sem-acesso": { tone: "error", text: "Sua conta não tem acesso a esta área." },
  "barbearia-excluida": { tone: "success", text: "Barbearia excluída. Se você participa de outra barbearia, é só abrir o painel." },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; aviso?: string; erro?: string }>;
}) {
  const params = await searchParams;
  const user = await getSessionUser();
  const safeRedirect = params.redirect?.startsWith("/") && !params.redirect.startsWith("//") ? params.redirect : "/app";
  if (user && !params.erro) redirect(safeRedirect);

  const notice = notices[params.aviso ?? params.erro ?? ""];

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Entrar no Navalha</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">Bem-vindo de volta! Acesse o painel da sua barbearia.</p>

      {notice && (
        <div
          role="status"
          className={
            notice.tone === "success"
              ? "mb-4 flex gap-2 rounded-[10px] bg-success-soft p-3 text-sm text-success"
              : "mb-4 flex gap-2 rounded-[10px] bg-destructive-soft p-3 text-sm text-destructive"
          }
        >
          {notice.tone === "success" ? <CheckCircle2 className="size-4 shrink-0" /> : <CircleAlert className="size-4 shrink-0" />}
          {notice.text}
        </div>
      )}

      <LoginForm redirectTo={params.redirect} showDevMail={process.env.NODE_ENV !== "production"} />

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-semibold text-accent-text hover:underline">
          Teste grátis por 14 dias
        </Link>
      </p>
    </div>
  );
}
