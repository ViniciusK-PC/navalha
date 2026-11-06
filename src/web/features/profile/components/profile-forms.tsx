"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { Field } from "@/web/components/common/field";
import { ImageUpload } from "@/web/components/common/image-upload";
import { PhoneInput } from "@/web/components/common/masked-inputs";
import { PasswordInput } from "@/web/components/common/password-input";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { useActionForm } from "@/web/hooks/use-action-form";
import { cn } from "@/web/lib/utils";
import { changePasswordSchema, profileSchema, type ChangePasswordInput, type ProfileInput } from "@/shared/schemas/profile";
import { api } from "@/web/api/browser";

export function ProfileForm({
  initial,
  email,
  avatarUrl,
}: {
  initial: ProfileInput;
  email: string;
  avatarUrl: string | null;
}) {
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), defaultValues: initial });
  const { onSubmit, pending } = useActionForm(form, api.profile.updateProfile);
  const [avatar, setAvatar] = useState(avatarUrl);
  const errors = form.formState.errors;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Dados pessoais</CardTitle>
        <CardDescription>Como você aparece para a equipe.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <div className="flex items-center gap-4">
            <ImageUpload value={avatar} onChange={setAvatar} upload={api.profile.updateAvatar} shape="circle" label="Foto de perfil" />
            <p className="text-sm text-muted-foreground">Clique na foto para trocar. JPG, PNG ou WebP até 5 MB.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome completo" htmlFor="fullName" error={errors.fullName?.message} required>
              <Input id="fullName" autoComplete="name" {...form.register("fullName")} />
            </Field>
            <Field label="WhatsApp" htmlFor="phone" error={errors.phone?.message}>
              <Controller control={form.control} name="phone" render={({ field }) => <PhoneInput id="phone" {...field} />} />
            </Field>
          </div>
          <Field label="E-mail" hint="O e-mail é usado para entrar no sistema.">
            <Input value={email} readOnly disabled />
          </Field>
          <div className="flex justify-end">
            <SubmitButton loading={pending}>Salvar dados</SubmitButton>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function PasswordForm() {
  const form = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const { onSubmit, pending } = useActionForm(form, api.profile.changePassword, {
    onSuccess: () => form.reset({ currentPassword: "", newPassword: "", confirmPassword: "" }),
  });
  const errors = form.formState.errors;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Alterar senha</CardTitle>
        <CardDescription>Use pelo menos 8 caracteres, com letras e números.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-3 sm:items-start">
          <Field label="Senha atual" htmlFor="currentPassword" error={errors.currentPassword?.message}>
            <PasswordInput id="currentPassword" autoComplete="current-password" {...form.register("currentPassword")} />
          </Field>
          <Field label="Nova senha" htmlFor="newPassword" error={errors.newPassword?.message}>
            <PasswordInput id="newPassword" autoComplete="new-password" {...form.register("newPassword")} />
          </Field>
          <Field label="Confirmar nova senha" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
            <PasswordInput id="confirmPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
          </Field>
          <div className="flex justify-end sm:col-span-3">
            <SubmitButton loading={pending}>Alterar senha</SubmitButton>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

const themes = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Escuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Monitor },
] as const;

export function ThemeForm() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [, start] = useTransition();
  useEffect(() => setMounted(true), []);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Aparência</CardTitle>
        <CardDescription>Escolha o tema do painel neste aparelho.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-2 sm:w-96" role="radiogroup" aria-label="Tema">
          {themes.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mounted && theme === value}
              onClick={() => {
                setTheme(value);
                start(() => void api.profile.updateTheme(value));
              }}
              className={cn(
                "flex flex-col items-center gap-2 rounded-[10px] border p-3 text-sm hover:bg-muted",
                mounted && theme === value && "border-primary bg-primary-soft",
              )}
            >
              <Icon className="size-5" /> {label}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
