"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { PasswordInput } from "@/web/components/common/password-input";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { useActionForm } from "@/web/hooks/use-action-form";
import { acceptInviteSchema, type AcceptInviteInput } from "@/shared/schemas/auth";
import { api } from "@/web/api/browser";

export function AcceptInviteButton({ token }: { token: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      className="w-full"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await api.auth.acceptInvitation(token);
          if (r && !r.ok) toast.error(r.error);
        })
      }
    >
      Aceitar convite
    </Button>
  );
}

export function CreateAccountFromInvite({ token, email, defaultName }: { token: string; email: string; defaultName: string }) {
  const form = useForm<AcceptInviteInput>({
    resolver: zodResolver(acceptInviteSchema),
    defaultValues: { token, fullName: defaultName, password: "", confirmPassword: "" },
  });
  const { onSubmit, pending } = useActionForm(form, api.auth.acceptInvitationWithNewAccount);
  const errors = form.formState.errors;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <Field label="E-mail">
        <Input value={email} readOnly disabled />
      </Field>
      <Field label="Seu nome" htmlFor="fullName" error={errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" {...form.register("fullName")} />
      </Field>
      <Field label="Crie uma senha" htmlFor="password" error={errors.password?.message}>
        <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirmar senha" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <PasswordInput id="confirmPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      <SubmitButton loading={pending} size="lg" loadingText="Criando acesso…">
        Aceitar convite e entrar
      </SubmitButton>
    </form>
  );
}

/** Quem está logado com outro e-mail sai para entrar com o e-mail do convite. */
export function SignOutToSwitchButton({ email }: { email: string }) {
  const [pending, start] = useTransition();
  return (
    <Button variant="outline" className="w-full" disabled={pending} onClick={() => start(async () => void (await api.auth.signOut()))}>
      Sair e entrar com {email}
    </Button>
  );
}
