"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { Field } from "@/web/components/common/field";
import { PhoneInput } from "@/web/components/common/masked-inputs";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/web/components/ui/sheet";
import { Textarea } from "@/web/components/ui/textarea";
import { useActionForm } from "@/web/hooks/use-action-form";
import { formatPhone } from "@/shared/format";
import { CLIENT_SOURCES, clientSchema, clientSourceLabels, type ClientInput } from "@/shared/schemas/clients";
import { api } from "@/web/api/browser";

export type ClientFormData = {
  id: string;
  fullName: string;
  phoneWhatsapp: string;
  email: string | null;
  birthDate: string | null;
  cpf: string | null;
  gender: string | null;
  source: string | null;
  preferredStaffId: string | null;
  tags: string[];
  notes: string | null;
  marketingConsentAt: Date | null;
};

function toForm(c: ClientFormData | null): ClientInput {
  return {
    id: c?.id,
    fullName: c?.fullName ?? "",
    phoneWhatsapp: c ? formatPhone(c.phoneWhatsapp) : "",
    email: c?.email ?? "",
    birthDate: c?.birthDate ?? "",
    cpf: c?.cpf ?? "",
    gender: c?.gender ?? "",
    source: (c?.source as ClientInput["source"]) ?? "",
    preferredStaffId: c?.preferredStaffId ?? "",
    tags: c?.tags.join(", ") ?? "",
    notes: c?.notes ?? "",
    marketingConsent: !!c?.marketingConsentAt,
  };
}

export function ClientFormSheet({
  open,
  onOpenChange,
  client,
  barbers,
  showContact = true,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  client: ClientFormData | null;
  barbers: { id: string; fullName: string }[];
  showContact?: boolean;
}) {
  const router = useRouter();
  const form = useForm<ClientInput>({ resolver: zodResolver(clientSchema), defaultValues: toForm(client) });
  const { onSubmit, pending } = useActionForm(form, api.clients.saveClient, {
    onSuccess: (data) => {
      onOpenChange(false);
      if (!client) router.push(`/app/clientes/${data.id}`);
    },
  });
  const errors = form.formState.errors as typeof form.formState.errors & { duplicateId?: { message?: string } };

  useEffect(() => {
    if (open) form.reset(toForm(client));
  }, [open, client, form]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>{client ? "Editar cliente" : "Novo cliente"}</SheetTitle>
          <SheetDescription>Nome e WhatsApp são obrigatórios; o resto ajuda no relacionamento.</SheetDescription>
        </SheetHeader>
        <form id="client-form" onSubmit={onSubmit} noValidate className="grid gap-4 p-4">
          <Field label="Nome completo" htmlFor="fullName" error={errors.fullName?.message} required>
            <Input id="fullName" autoComplete="off" {...form.register("fullName")} />
          </Field>
          {(showContact || !client) && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="WhatsApp" htmlFor="phone" error={errors.phoneWhatsapp?.message} required>
                <Controller control={form.control} name="phoneWhatsapp" render={({ field }) => <PhoneInput id="phone" {...field} />} />
                {errors.duplicateId?.message && (
                  <Link href={`/app/clientes/${errors.duplicateId.message}`} className="text-xs font-medium text-accent-text hover:underline">
                    Abrir cadastro existente
                  </Link>
                )}
              </Field>
              <Field label="E-mail" htmlFor="email" error={errors.email?.message}>
                <Input id="email" type="email" inputMode="email" {...form.register("email")} />
              </Field>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Data de nascimento" htmlFor="birthDate" error={errors.birthDate?.message}>
              <Input id="birthDate" type="date" {...form.register("birthDate")} />
            </Field>
            <Field label="CPF" htmlFor="cpf" error={errors.cpf?.message}>
              <Input id="cpf" inputMode="numeric" placeholder="000.000.000-00" {...form.register("cpf")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Como conheceu">
              <Controller
                control={form.control}
                name="source"
                render={({ field }) => (
                  <Select value={field.value || "__none"} onValueChange={(v) => field.onChange(v === "__none" ? "" : v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">Não informado</SelectItem>
                      {CLIENT_SOURCES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {clientSourceLabels[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field label="Barbeiro preferido">
              <Controller
                control={form.control}
                name="preferredStaffId"
                render={({ field }) => (
                  <Select value={field.value || "__none"} onValueChange={(v) => field.onChange(v === "__none" ? "" : v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">Sem preferência</SelectItem>
                      {barbers.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field label="Etiquetas" htmlFor="tags" hint="Separe por vírgulas. Ex.: VIP, prefere manhã.">
            <Input id="tags" {...form.register("tags")} />
          </Field>
          <Field label="Observações" htmlFor="notes" error={errors.notes?.message}>
            <Textarea id="notes" rows={3} {...form.register("notes")} />
          </Field>
          <label className="flex items-start gap-3 text-sm">
            <Controller
              control={form.control}
              name="marketingConsent"
              render={({ field }) => <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} className="mt-0.5" />}
            />
            <span>
              Aceita receber promoções e lembretes de retorno
              <span className="block text-xs text-muted-foreground">Consentimento exigido pela LGPD para campanhas.</span>
            </span>
          </label>
        </form>
        <SheetFooter className="sticky bottom-0 flex-row justify-end border-t bg-background">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <SubmitButton form="client-form" loading={pending}>
            {client ? "Salvar" : "Cadastrar cliente"}
          </SubmitButton>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
