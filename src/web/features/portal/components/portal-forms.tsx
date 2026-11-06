"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus, Check, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { Field } from "@/web/components/common/field";
import { PhoneInput } from "@/web/components/common/masked-inputs";
import { PasswordInput } from "@/web/components/common/password-input";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { useActionForm } from "@/web/hooks/use-action-form";
import { downloadIcs } from "@/shared/ics";
import { clientAccountSchema, clientProfileSchema, type ClientAccountInput, type ClientProfileInput } from "@/shared/schemas/portal";
import { api } from "@/web/api/browser";

export function CreateAccountForm({ token, loggedInAs }: { token: string; loggedInAs: string | null }) {
  const form = useForm<ClientAccountInput>({ resolver: zodResolver(clientAccountSchema), defaultValues: { token, email: "", password: "", confirmPassword: "" } });
  const { onSubmit, pending } = useActionForm(form, api.portal.createClientAccount);
  const [linking, start] = useTransition();
  const e = form.formState.errors;
  if (loggedInAs) {
    return (
      <div className="grid gap-3 text-sm">
        <p>
          Você está conectado como <b>{loggedInAs}</b>. Quer ligar este cadastro à sua conta?
        </p>
        <Button
          disabled={linking}
          onClick={() =>
            start(async () => {
              const r = await api.portal.linkClientAccount(token);
              if (r && !r.ok) toast.error(r.error);
            })
          }
        >
          {linking && <Loader2 className="size-4 animate-spin" />} Ligar à minha conta
        </Button>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <Field label="E-mail" htmlFor="email" error={e.email?.message} required>
        <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Field label="Senha" htmlFor="password" error={e.password?.message} hint="Pelo menos 8 caracteres, com letras e números." required>
        <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirme a senha" htmlFor="confirmPassword" error={e.confirmPassword?.message} required>
        <PasswordInput id="confirmPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      <SubmitButton loading={pending} loadingText="Criando…">
        Criar minha conta
      </SubmitButton>
    </form>
  );
}

/** Confirmar presença e adicionar à agenda do celular, direto do Início do portal. */
export function NextAppointmentActions({
  token,
  status,
  ics,
}: {
  token: string;
  status: string;
  ics: { title: string; description: string; location: string; start: string; end: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      {status === "scheduled" && (
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await api.booking.confirmByClient(token);
              if (r.ok) {
                toast.success("Presença confirmada. Até lá!");
                router.refresh();
              } else toast.error(r.error);
            })
          }
        >
          <Check className="size-4" /> Confirmar presença
        </Button>
      )}
      <Button asChild size="sm" variant="outline">
        <a href={`/a/${token}`}>Reagendar ou cancelar</a>
      </Button>
      <Button size="sm" variant="ghost" onClick={() => downloadIcs({ ...ics, start: new Date(ics.start), end: new Date(ics.end) })}>
        <CalendarPlus className="size-4" /> Agenda do celular
      </Button>
    </div>
  );
}

export function ClientProfileForm({ initial }: { initial: ClientProfileInput }) {
  const form = useForm<ClientProfileInput>({ resolver: zodResolver(clientProfileSchema), defaultValues: initial });
  const { onSubmit, pending } = useActionForm(form, api.portal.updateClientProfile);
  const e = form.formState.errors;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Meus dados</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <Field label="Nome" htmlFor="fullName" error={e.fullName?.message} required>
            <Input id="fullName" autoComplete="name" {...form.register("fullName")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp" htmlFor="whatsapp" error={e.whatsapp?.message} required>
              <Controller control={form.control} name="whatsapp" render={({ field }) => <PhoneInput id="whatsapp" {...field} />} />
            </Field>
            <Field label="Data de nascimento" htmlFor="birthDate" error={e.birthDate?.message}>
              <Input id="birthDate" type="date" {...form.register("birthDate")} />
            </Field>
          </div>
          <Field label="E-mail" htmlFor="email" error={e.email?.message}>
            <Input id="email" type="email" {...form.register("email")} />
          </Field>
          <Controller
            control={form.control}
            name="marketing"
            render={({ field }) => (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} className="mt-0.5" />
                Aceito receber lembretes, novidades e promoções da barbearia pelo WhatsApp.
              </label>
            )}
          />
          <div className="flex justify-end">
            <SubmitButton loading={pending}>Salvar</SubmitButton>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function DeleteAccountCard() {
  const [open, setOpen] = useState(false);
  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="text-base text-destructive">Excluir minha conta</CardTitle>
        <CardDescription>
          Apagamos sua conta e removemos seu nome, telefone, e-mail e fotos dos cadastros nas barbearias (LGPD). O histórico de atendimentos fica anônimo.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          <Trash2 className="size-4" /> Excluir minha conta
        </Button>
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title="Excluir sua conta de vez?"
          description="Digite EXCLUIR para confirmar. Não dá para desfazer."
          typeToConfirm="EXCLUIR"
          confirmLabel="Excluir"
          destructive
          onConfirm={async () => {
            const r = await api.portal.deleteMyAccount("EXCLUIR");
            if (r && !r.ok) toast.error(r.error);
          }}
        />
      </CardContent>
    </Card>
  );
}

export function RequestPlanButton({ planId, disabled }: { planId: string; disabled?: boolean }) {
  const [pending, start] = useTransition();
  const [sent, setSent] = useState(false);
  return (
    <Button
      disabled={disabled || pending || sent}
      onClick={() =>
        start(async () => {
          const r = await api.portal.requestPortalSubscription(planId);
          if (r.ok) {
            toast.success(r.message);
            setSent(true);
          } else toast.error(r.error);
        })
      }
    >
      {sent ? "Pedido enviado" : "Quero assinar"}
    </Button>
  );
}
