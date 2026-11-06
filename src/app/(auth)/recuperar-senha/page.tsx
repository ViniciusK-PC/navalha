import type { Metadata } from "next";
import { RequestResetForm } from "@/web/features/auth/components/password-recovery-forms";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function RecoverPasswordPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Esqueceu sua senha?</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha.
      </p>
      <RequestResetForm showDevMail={process.env.NODE_ENV !== "production"} />
    </div>
  );
}
