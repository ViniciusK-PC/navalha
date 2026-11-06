"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarX, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { PhoneInput } from "@/web/components/common/masked-inputs";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Textarea } from "@/web/components/ui/textarea";
import { useActionForm } from "@/web/hooks/use-action-form";
import { formatDate } from "@/shared/format";
import type { DayHours } from "@/shared/schemas/hours";
import { WeeklyHoursEditor } from "@/web/features/hours/weekly-hours-editor";
import { UFS } from "@/shared/schemas/onboarding";
import { organizationInfoSchema, type OrganizationInfoInput } from "@/shared/schemas/settings";
import { api } from "@/web/api/browser";

export function OrganizationInfoForm({ initial, origin }: { initial: OrganizationInfoInput; origin: string }) {
  const form = useForm<OrganizationInfoInput>({ resolver: zodResolver(organizationInfoSchema), defaultValues: initial });
  const { onSubmit, pending } = useActionForm(form, api.settings.saveOrganizationInfo);
  const errors = form.formState.errors;
  const [cepLoading, setCepLoading] = useState(false);

  async function lookupCep(value: string) {
    const digits = value.replace(/\D/g, "");
    if (digits.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (data.erro) {
        form.setError("cep", { message: "CEP não encontrado. Preencha o endereço manualmente." });
        return;
      }
      form.clearErrors("cep");
      form.setValue("street", data.logradouro ?? "");
      form.setValue("district", data.bairro ?? "");
      form.setValue("city", data.localidade ?? "", { shouldValidate: true });
      if ((UFS as readonly string[]).includes(data.uf)) form.setValue("state", data.uf, { shouldValidate: true });
    } catch {
      toast.info("Não foi possível buscar o CEP agora. Preencha o endereço manualmente.");
    } finally {
      setCepLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Dados da barbearia</CardTitle>
        <CardDescription>Aparecem na página de agendamento, nos recibos e nas mensagens.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome da barbearia" htmlFor="name" error={errors.name?.message} required>
              <Input id="name" {...form.register("name")} />
            </Field>
            <Field label="Razão social" htmlFor="legalName" error={errors.legalName?.message}>
              <Input id="legalName" {...form.register("legalName")} />
            </Field>
            <Field label="CPF ou CNPJ" htmlFor="document" error={errors.document?.message}>
              <Input id="document" inputMode="numeric" {...form.register("document")} />
            </Field>
            <Field label="E-mail" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" {...form.register("email")} />
            </Field>
            <Field label="WhatsApp" htmlFor="whatsapp" error={errors.whatsapp?.message} required>
              <Controller control={form.control} name="whatsapp" render={({ field }) => <PhoneInput id="whatsapp" {...field} />} />
            </Field>
            <Field label="Telefone fixo" htmlFor="phone" error={errors.phone?.message}>
              <Controller control={form.control} name="phone" render={({ field }) => <PhoneInput id="phone" {...field} value={field.value ?? ""} />} />
            </Field>
            <Field label="Instagram" htmlFor="instagram" error={errors.instagram?.message} hint="Só o usuário, ex.: @minhabarbearia">
              <Input id="instagram" {...form.register("instagram")} />
            </Field>
            <Field label="Link da página de agendamento" htmlFor="slug" error={errors.slug?.message} hint={`${origin}/b/${form.watch("slug")}`}>
              <Input id="slug" {...form.register("slug")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[160px_1fr_110px]">
            <Field label="CEP" htmlFor="cep" error={errors.cep?.message} hint={cepLoading ? "Buscando endereço…" : undefined}>
              <Input
                id="cep"
                inputMode="numeric"
                placeholder="00000-000"
                maxLength={9}
                {...form.register("cep")}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "").slice(0, 8);
                  form.setValue("cep", d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d, { shouldDirty: true });
                  if (d.length === 8) lookupCep(d);
                }}
              />
            </Field>
            <Field label="Rua" htmlFor="street" error={errors.street?.message}>
              <Input id="street" {...form.register("street")} />
            </Field>
            <Field label="Número" htmlFor="number" error={errors.number?.message}>
              <Input id="number" {...form.register("number")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_1fr_100px]">
            <Field label="Complemento" htmlFor="complement" error={errors.complement?.message}>
              <Input id="complement" {...form.register("complement")} />
            </Field>
            <Field label="Bairro" htmlFor="district" error={errors.district?.message}>
              <Input id="district" {...form.register("district")} />
            </Field>
            <Field label="Cidade" htmlFor="city" error={errors.city?.message} required>
              <Input id="city" {...form.register("city")} />
            </Field>
            <Field label="UF" error={errors.state?.message} required>
              <Controller
                control={form.control}
                name="state"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full" aria-label="Estado">
                      <SelectValue placeholder="UF" />
                    </SelectTrigger>
                    <SelectContent>
                      {UFS.map((uf) => (
                        <SelectItem key={uf} value={uf}>
                          {uf}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field label="Descrição" htmlFor="description" error={errors.description?.message} hint="Um resumo curto que aparece na sua página de agendamento.">
            <Textarea id="description" rows={3} {...form.register("description")} />
          </Field>
          <div className="flex justify-end">
            <SubmitButton loading={pending}>Salvar dados</SubmitButton>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function OpeningHoursForm({ initial }: { initial: DayHours[] }) {
  const [days, setDays] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Horário de funcionamento</CardTitle>
        <CardDescription>Use mais de um intervalo no dia para a pausa do almoço. A jornada de cada barbeiro fica em Equipe.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <WeeklyHoursEditor value={days} onChange={setDays} />
        <div className="flex justify-end">
          <SubmitButton
            type="button"
            loading={pending}
            onClick={() =>
              start(async () => {
                const r = await api.settings.saveOpeningHours({ days });
                if (r.ok) toast.success(r.message);
                else toast.error(r.error);
              })
            }
          >
            Salvar horários
          </SubmitButton>
        </div>
      </CardContent>
    </Card>
  );
}

export function ClosedDatesCard({ dates, today }: { dates: { id: string; date: string; reason: string | null }[]; today: string }) {
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const upcoming = dates.filter((d) => d.date >= today);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Feriados e datas fechadas</CardTitle>
        <CardDescription>Nesses dias ninguém consegue agendar pela página.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <Field label="Data" htmlFor="closed-date">
            <Input id="closed-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="sm:w-44" />
          </Field>
          <Field label="Motivo (opcional)" htmlFor="closed-reason" className="flex-1">
            <Input id="closed-reason" placeholder="Ex.: Natal" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Button
            disabled={!date || pending}
            onClick={() =>
              start(async () => {
                const r = await api.settings.addClosedDate({ date, reason });
                if (r.ok) {
                  toast.success(r.message);
                  setDate("");
                  setReason("");
                } else toast.error(r.error);
              })
            }
          >
            Adicionar
          </Button>
        </div>
        {upcoming.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarX className="size-4" /> Nenhuma data fechada pela frente.
          </p>
        ) : (
          <ul className="divide-y rounded-[10px] border">
            {upcoming.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{formatDate(`${d.date}T12:00:00`)}</span>
                  {d.reason && <span className="text-muted-foreground"> · {d.reason}</span>}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Remover data"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await api.settings.removeClosedDate(d.id);
                      if (r.ok) toast.success(r.message);
                      else toast.error(r.error);
                    })
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
