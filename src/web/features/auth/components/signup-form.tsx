"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { PhoneInput } from "@/web/components/common/masked-inputs";
import { PasswordInput } from "@/web/components/common/password-input";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { useActionForm } from "@/web/hooks/use-action-form";
import { cn } from "@/web/lib/utils";
import { passwordStrength, signUpSchema, type SignUpInput } from "@/shared/schemas/auth";
import { api } from "@/web/api/browser";

const strengthLabels = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"];

export function SignUpForm({ showDevMail }: { showDevMail: boolean }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: "",
      organizationName: "",
      email: "",
      whatsapp: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });
  const { onSubmit, pending } = useActionForm(form, api.auth.signUp, {
    onSuccess: (data) => setSentTo(data.email),
  });
  const errors = form.formState.errors;
  const password = form.watch("password") ?? "";
  const strength = passwordStrength(password);

  if (sentTo) return <CheckYourEmail email={sentTo} showDevMail={showDevMail} />;

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <Field label="Nome completo" htmlFor="fullName" error={errors.fullName?.message} required>
        <Input id="fullName" autoComplete="name" {...form.register("fullName")} />
      </Field>
      <Field label="Nome da barbearia" htmlFor="organizationName" error={errors.organizationName?.message} required>
        <Input id="organizationName" autoComplete="organization" {...form.register("organizationName")} />
      </Field>
      <Field label="E-mail" htmlFor="email" error={errors.email?.message} required>
        <Input id="email" type="email" autoComplete="email" inputMode="email" {...form.register("email")} />
      </Field>
      <Field label="WhatsApp" htmlFor="whatsapp" error={errors.whatsapp?.message} required>
        <Controller
          control={form.control}
          name="whatsapp"
          render={({ field }) => <PhoneInput id="whatsapp" {...field} />}
        />
      </Field>
      <Field label="Senha" htmlFor="password" error={errors.password?.message} required>
        <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
        {password && (
          <div className="mt-1 flex items-center gap-2" aria-live="polite">
            <div className="flex flex-1 gap-1">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1 flex-1 rounded-full bg-border",
                    i < strength && (strength <= 1 ? "bg-destructive" : strength <= 2 ? "bg-warning" : "bg-success"),
                  )}
                />
              ))}
            </div>
            <span className="text-xs text-muted-foreground">{strengthLabels[strength]}</span>
          </div>
        )}
      </Field>
      <Field label="Confirmar senha" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
        <PasswordInput id="confirmPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>

      <div className="grid gap-1.5">
        <label className="flex items-start gap-3 text-sm leading-snug">
          <Controller
            control={form.control}
            name="acceptTerms"
            render={({ field }) => (
              <Checkbox
                className="mt-0.5"
                checked={field.value}
                onCheckedChange={(v) => field.onChange(v === true)}
                aria-invalid={!!errors.acceptTerms}
              />
            )}
          />
          <span>
            Li e aceito os{" "}
            <Link href="/termos" target="_blank" className="font-medium text-accent-text hover:underline">
              Termos de uso
            </Link>{" "}
            e a{" "}
            <Link href="/privacidade" target="_blank" className="font-medium text-accent-text hover:underline">
              Política de privacidade
            </Link>
            .
          </span>
        </label>
        {errors.acceptTerms && (
          <p className="text-xs font-medium text-destructive" role="alert">
            {errors.acceptTerms.message}
          </p>
        )}
      </div>

      <SubmitButton loading={pending} loadingText="Criando sua conta…" size="lg">
        Criar conta grátis
      </SubmitButton>
      <p className="text-center text-xs text-muted-foreground">14 dias grátis. Sem cartão de crédito.</p>
    </form>
  );
}

function CheckYourEmail({ email, showDevMail }: { email: string; showDevMail: boolean }) {
  const [cooldown, setCooldown] = useState(60);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  return (
    <div className="text-center">
      <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-primary-soft text-accent-text">
        <MailCheck className="size-6" aria-hidden />
      </div>
      <h2 className="text-xl font-semibold">Enviamos um link de confirmação para o seu e-mail</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Abra o e-mail enviado para <strong className="text-foreground">{email}</strong> e clique em “Confirmar meu
        e-mail” para começar.
      </p>
      <div className="mt-6 grid gap-2">
        <Button
          variant="outline"
          disabled={cooldown > 0 || pending}
          onClick={() =>
            startTransition(async () => {
              const r = await api.auth.resendVerification({ email });
              if (r.ok) {
                toast.success(r.message);
                setCooldown(60);
              } else toast.error(r.error);
            })
          }
        >
          {cooldown > 0 ? `Reenviar e-mail (${cooldown}s)` : "Reenviar e-mail"}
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
