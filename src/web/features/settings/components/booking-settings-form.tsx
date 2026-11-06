"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { BookingLinkCard } from "@/web/components/common/booking-link-card";
import { Field } from "@/web/components/common/field";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Switch } from "@/web/components/ui/switch";
import { Textarea } from "@/web/components/ui/textarea";
import { useActionForm } from "@/web/hooks/use-action-form";
import { operationModeLabels } from "@/shared/i18n/pt-BR";
import { bookingSettingsSchema, type BookingSettingsInput } from "@/shared/schemas/settings";
import { SwitchRow } from "@/web/features/settings/components/settings-nav";
import { api } from "@/web/api/browser";

export function BookingSettingsForm({ initial, slug }: { initial: BookingSettingsInput; slug: string }) {
  const form = useForm<BookingSettingsInput>({ resolver: zodResolver(bookingSettingsSchema), defaultValues: initial });
  const { onSubmit, pending } = useActionForm(form, api.settings.saveBookingSettings);
  const e = form.formState.errors;
  const num = (name: keyof BookingSettingsInput, label: string, hint?: string, suffix?: string) => (
    <Field label={label} htmlFor={name} error={e[name]?.message as string | undefined} hint={hint}>
      <div className="flex items-center gap-2">
        <Input id={name} type="number" inputMode="numeric" className="w-28" {...form.register(name)} />
        {suffix && <span className="text-sm text-muted-foreground">{suffix}</span>}
      </div>
    </Field>
  );

  return (
    <div className="grid gap-6">
      <BookingLinkCard slug={slug} />
      <form onSubmit={onSubmit} noValidate className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Como a barbearia atende</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            <SwitchRow label="Agendamento online ativo" description="Desligado, a página mostra só o WhatsApp da barbearia.">
              <Controller control={form.control} name="onlineBookingEnabled" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
            </SwitchRow>
            <SwitchRow label="Cliente escolhe o profissional" description="Desligado, o sistema escolhe quem estiver livre.">
              <Controller control={form.control} name="allowChooseBarber" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
            </SwitchRow>
            <Field label="Modo de operação" className="max-w-xs pt-2">
              <Controller
                control={form.control}
                name="operationMode"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(operationModeLabels).map(([k, l]) => (
                        <SelectItem key={k} value={k}>
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Regras de horário</CardTitle>
            <CardDescription>Valem para a página de agendamento e para o portal do cliente.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Intervalo entre horários oferecidos" error={e.slotIntervalMin?.message}>
              <Controller
                control={form.control}
                name="slotIntervalMin"
                render={({ field }) => (
                  <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[10, 15, 20, 30].map((m) => (
                        <SelectItem key={m} value={String(m)}>
                          {m} minutos
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            {num("bufferMin", "Intervalo entre atendimentos", "Tempo livre para limpar a cadeira.", "minutos")}
            {num("minAdvanceMin", "Antecedência mínima", "Ex.: 60 = não aceita agendar para daqui a menos de 1 hora.", "minutos")}
            {num("maxAdvanceDays", "Antecedência máxima", undefined, "dias")}
            {num("cancelDeadlineHours", "Prazo para cancelar ou remarcar online", "Depois disso, só falando com a barbearia.", "horas antes")}
            {num("maxFutureBookingsPerClient", "Agendamentos futuros por cliente", undefined, "no máximo")}
            {num("blockAfterNoShows", "Bloquear agendamento online após", "Faltas em 90 dias. Use 0 para nunca bloquear.", "faltas")}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mensagens</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label="Mensagem na confirmação" htmlFor="confirmationMessage" error={e.confirmationMessage?.message} hint="Aparece na tela de agendamento confirmado. Ex.: chegue 5 minutos antes.">
              <Textarea id="confirmationMessage" rows={2} {...form.register("confirmationMessage")} />
            </Field>
            <Field label="Link de avaliação do Google" htmlFor="googleReviewUrl" error={e.googleReviewUrl?.message} hint="Quem der 5 estrelas é convidado a avaliar também no Google.">
              <Input id="googleReviewUrl" placeholder="https://g.page/r/..." {...form.register("googleReviewUrl")} />
            </Field>
          </CardContent>
        </Card>
        <div className="flex justify-end">
          <SubmitButton loading={pending}>Salvar agendamento online</SubmitButton>
        </div>
      </form>
    </div>
  );
}
