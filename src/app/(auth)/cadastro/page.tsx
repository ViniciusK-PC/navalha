import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/web/lib/session";
import { SignUpForm } from "@/web/features/auth/components/signup-form";

export const metadata: Metadata = { title: "Criar conta" };

export default async function SignUpPage() {
  if (await getSessionUser()) redirect("/app");

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Crie a conta da sua barbearia</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        Em poucos minutos sua agenda online estará no ar.
      </p>
      <SignUpForm showDevMail={process.env.NODE_ENV !== "production"} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-semibold text-accent-text hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
