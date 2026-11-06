"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Field } from "@/web/components/common/field";
import { PasswordInput } from "@/web/components/common/password-input";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { useActionForm } from "@/web/hooks/use-action-form";
import {
  emailOnlySchema,
  resetPasswordSchema,
  type EmailOnlyInput,
  type ResetPasswordInput,
} from "@/shared/schemas/auth";
import { api } from "@/web/api/browser";

export function RequestResetForm({ showDevMail }: { showDevMail: boolean }) {
  const [sent, setSent] = useState(false);
  const form = useForm<EmailOnlyInput>({ resolver: zodResolver(emailOnlySchema), defaultValues: { email: "" } });
  const { onSubmit, pending } = useActionForm(form, api.auth.requestPasswordReset, {
    successToast: false,
    onSuccess: () => setSent(true),
  });

  if (sent) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-primary-soft text-accent-text">
          <MailCheck className="size-6" aria-hidden />
        </div>
        <p className="text-sm">
          Se este e-mail estiver cadastrado, você receberá um link para redefinir sua senha.
        </p>
        <div className="mt-6 grid gap-2">
          <Button asChild variant="outline">
            <Link href="/entrar">Voltar para o login</Link>
          </Button>
          {showDevMail && (
            <Button asChild variant="ghost">
              <Link href="/dev/emails" target="_blank">
                Abrir caixa de e-mails de teste
              </Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <Field label="E-mail" htmlFor="email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" {...form.register("email")} />
      </Field>
      <SubmitButton loading={pending} loadingText="Enviando…" size="lg">
        Enviar link
      </SubmitButton>
      <Link href="/entrar" className="text-center text-sm font-medium text-accent-text hover:underline">
        Voltar para o login
      </Link>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, password: "", confirmPassword: "" },
  });
  const { onSubmit, pending } = useActionForm(form, api.auth.resetPassword, {
    successToast: false,
    onSuccess: () => router.push("/entrar?aviso=senha-redefinida"),
  });
  const errors = form.formState.errors;

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <Field label="Nova senha" htmlFor="password" error={errors.password?.message}>
        <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirmar nova senha" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <PasswordInput id="confirmPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      <SubmitButton loading={pending} size="lg">
        Salvar nova senha
      </SubmitButton>
    </form>
  );
}
