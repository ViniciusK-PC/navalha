"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailWarning } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { PasswordInput } from "@/web/components/common/password-input";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { signInSchema, type SignInInput } from "@/shared/schemas/auth";
import { api } from "@/web/api/browser";

export function LoginForm({ redirectTo, showDevMail }: { redirectTo?: string; showDevMail: boolean }) {
  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "", redirectTo },
  });
  const [pending, startTransition] = useTransition();
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, startResend] = useTransition();
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit((values) => {
    setUnverifiedEmail(null);
    startTransition(async () => {
      const result = await api.auth.signIn(values);
      if (!result || result.ok) return;
      if (result.fieldErrors?.unverified) {
        setUnverifiedEmail(values.email);
        return;
      }
      toast.error(result.error);
    });
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      {unverifiedEmail && (
        <div className="rounded-[10px] border border-warning/30 bg-warning-soft p-4 text-sm">
          <div className="flex gap-2 font-medium text-warning">
            <MailWarning className="size-4 shrink-0" aria-hidden /> Confirme seu e-mail antes de entrar.
          </div>
          <p className="mt-1 text-foreground">
            Enviamos um link de confirmação para <strong>{unverifiedEmail}</strong>.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={resending}
              onClick={() =>
                startResend(async () => {
                  const r = await api.auth.resendVerification({ email: unverifiedEmail });
                  if (r.ok) toast.success(r.message);
                  else toast.error(r.error);
                })
              }
            >
              Reenviar e-mail
            </Button>
            {showDevMail && (
              <Button asChild size="sm" variant="ghost">
                <Link href="/dev/emails" target="_blank">
                  Abrir caixa de e-mails de teste
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}

      <Field label="E-mail" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" {...form.register("email")} />
      </Field>

      <Field label="Senha" htmlFor="password" error={errors.password?.message}>
        <PasswordInput id="password" autoComplete="current-password" {...form.register("password")} />
      </Field>

      <div className="-mt-1 text-right">
        <Link href="/recuperar-senha" className="text-sm font-medium text-accent-text hover:underline">
          Esqueci minha senha
        </Link>
      </div>

      <SubmitButton loading={pending} loadingText="Entrando…" size="lg">
        Entrar
      </SubmitButton>
    </form>
  );
}
