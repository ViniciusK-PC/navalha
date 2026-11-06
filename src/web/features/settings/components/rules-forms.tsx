"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/web/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Switch } from "@/web/components/ui/switch";
import { useActionForm } from "@/web/hooks/use-action-form";
import { notificationTypeLabels, pixKeyTypeLabels } from "@/shared/i18n/pt-BR";
import {
  clubLoyaltySettingsSchema,
  commissionSettingsSchema,
  paymentSettingsSchema,
  permissionSettingsSchema,
  type ClubLoyaltySettingsInput,
  type CommissionSettingsInput,
  type PaymentSettingsInput,
  type PermissionSettingsInput,
} from "@/shared/schemas/settings";
import { SwitchRow } from "@/web/features/settings/components/settings-nav";
import { api } from "@/web/api/browser";

export function PaymentSettingsForm({ initial, labels }: { initial: PaymentSettingsInput; labels: Record<string, string> }) {
  const form = useForm<PaymentSettingsInput>({ resolver: zodResolver(paymentSettingsSchema), defaultValues: initial });
  const { fields } = useFieldArray({ control: form.control, name: "methods" });
  const { onSubmit, pending } = useActionForm(form, api.settings.savePaymentSettings);
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Formas de pagamento e taxas</CardTitle>
          <CardDescription>A taxa da maquininha entra no cálculo do resultado e (se você escolher) da comissão.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {fields.map((f, i) => (
            <div key={f.id} className="flex items-center justify-between gap-3 rounded-[10px] border px-3 py-2">
              <span className="text-sm font-medium">{labels[f.id]}</span>
              <span className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <Input type="number" step="0.01" min={0} max={100} className="h-8 w-20" aria-label={`Taxa de ${labels[f.id]}`} {...form.register(`methods.${i}.feePercent`)} />
                  <span className="text-sm text-muted-foreground">%</span>
                </span>
                <Controller control={form.control} name={`methods.${i}.isActive`} render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} aria-label={`Ativar ${labels[f.id]}`} />} />
              </span>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Para criar novas formas ou ajustar prazos de recebimento, use <Link href="/app/financeiro" className="underline">Financeiro</Link>.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Chave Pix</CardTitle>
          <CardDescription>Usada para gerar o QR Code na comanda e nas cobranças do clube.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Tipo da chave" error={e.pixKeyType?.message}>
            <Controller
              control={form.control}
              name="pixKeyType"
              render={({ field }) => (
                <Select value={field.value || undefined} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(pixKeyTypeLabels).map(([k, l]) => (
                      <SelectItem key={k} value={k}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field label="Chave" htmlFor="pixKey" error={e.pixKey?.message}>
            <Input id="pixKey" {...form.register("pixKey")} />
          </Field>
          <Field label="Nome do recebedor" htmlFor="pixBeneficiaryName" error={e.pixBeneficiaryName?.message} hint="Até 25 letras, sem acentos de preferência.">
            <Input id="pixBeneficiaryName" maxLength={25} {...form.register("pixBeneficiaryName")} />
          </Field>
          <Field label="Cidade" htmlFor="pixCity" error={e.pixCity?.message}>
            <Input id="pixCity" maxLength={15} {...form.register("pixCity")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Regras do caixa e descontos</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          <SwitchRow label="Exigir caixa aberto para fechar comandas" description="Garante que todo recebimento entre na conferência do dia.">
            <Controller control={form.control} name="requireOpenCash" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
          </SwitchRow>
          <Field label="Desconto máximo para recepção e barbeiros" htmlFor="maxDiscountPercentStaff" error={e.maxDiscountPercentStaff?.message} hint="Acima disso, só a administração pode dar desconto.">
            <div className="flex items-center gap-2">
              <Input id="maxDiscountPercentStaff" type="number" min={0} max={100} className="w-24" {...form.register("maxDiscountPercentStaff")} />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
          </Field>
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <SubmitButton loading={pending}>Salvar pagamentos</SubmitButton>
      </div>
    </form>
  );
}

export function CommissionSettingsForm({ initial }: { initial: CommissionSettingsInput }) {
  const form = useForm<CommissionSettingsInput>({ resolver: zodResolver(commissionSettingsSchema), defaultValues: initial });
  const { onSubmit, pending } = useActionForm(form, api.settings.saveCommissionSettings);
  const mode = form.watch("subscriptionCommissionMode");
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} noValidate>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Regras de comissão</CardTitle>
          <CardDescription>
            O percentual de cada profissional fica em <Link href="/app/equipe" className="underline">Equipe</Link>; o de cada serviço, em <Link href="/app/servicos" className="underline">Serviços</Link>.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <Field label="Base de cálculo">
            <Controller
              control={form.control}
              name="commissionBase"
              render={({ field }) => (
                <RadioGroup value={field.value} onValueChange={field.onChange} className="grid gap-2">
                  <label className="flex items-start gap-2 text-sm">
                    <RadioGroupItem value="gross" className="mt-0.5" /> <span><b className="font-medium">Valor cobrado</b> — comissão sobre o preço do serviço.</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm">
                    <RadioGroupItem value="net_of_fees" className="mt-0.5" /> <span><b className="font-medium">Valor líquido</b> — desconta a taxa da maquininha antes de calcular.</span>
                  </label>
                </RadioGroup>
              )}
            />
          </Field>
          <SwitchRow label="Gorjeta vai 100% para o barbeiro" description="Desligado, a gorjeta fica com a barbearia.">
            <Controller control={form.control} name="tipsToBarber" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
          </SwitchRow>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Comissão por atendimento do clube">
              <Controller
                control={form.control}
                name="subscriptionCommissionMode"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={(v) => { field.onChange(v); form.setValue("subscriptionCommissionValue", ""); }}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fixed">Valor fixo por atendimento</SelectItem>
                      <SelectItem value="percent">% do preço do serviço</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field label={mode === "fixed" ? "Valor (R$)" : "Percentual (%)"} htmlFor="subscriptionCommissionValue" error={e.subscriptionCommissionValue?.message}>
              {mode === "fixed" ? (
                <Controller control={form.control} name="subscriptionCommissionValue" render={({ field }) => <MoneyInput id="subscriptionCommissionValue" {...field} />} />
              ) : (
                <Input id="subscriptionCommissionValue" type="number" min={0} max={100} {...form.register("subscriptionCommissionValue")} />
              )}
            </Field>
          </div>
          <div className="flex justify-end">
            <SubmitButton loading={pending}>Salvar regras</SubmitButton>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}

export function ClubLoyaltySettingsForm({ initial, loyaltyEnabled }: { initial: ClubLoyaltySettingsInput; loyaltyEnabled: boolean }) {
  const form = useForm<ClubLoyaltySettingsInput>({ resolver: zodResolver(clubLoyaltySettingsSchema), defaultValues: initial });
  const { onSubmit, pending } = useActionForm(form, api.settings.saveClubLoyaltySettings);
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Clube de assinatura</CardTitle>
            <CardDescription>Planos, assinantes e cobranças ficam no módulo do clube.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Field label="Tolerância após o vencimento" htmlFor="clubToleranceDays" error={e.clubToleranceDays?.message} hint="Depois desse prazo sem pagar, a assinatura fica suspensa.">
              <div className="flex items-center gap-2">
                <Input id="clubToleranceDays" type="number" className="w-24" {...form.register("clubToleranceDays")} />
                <span className="text-sm text-muted-foreground">dias</span>
              </div>
            </Field>
            <Button asChild variant="outline" className="w-fit">
              <Link href="/app/clube">Abrir o clube</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Fidelidade e retorno</CardTitle>
            <CardDescription>{loyaltyEnabled ? "Cartão fidelidade ativo." : "Cartão fidelidade desligado."} Regras completas no módulo de fidelidade.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Field label="Retorno padrão do cliente" htmlFor="defaultReturnDays" error={e.defaultReturnDays?.message} hint="Usado no radar de retorno enquanto o cliente tem menos de 3 visitas.">
              <div className="flex items-center gap-2">
                <Input id="defaultReturnDays" type="number" className="w-24" {...form.register("defaultReturnDays")} />
                <span className="text-sm text-muted-foreground">dias</span>
              </div>
            </Field>
            <Button asChild variant="outline" className="w-fit">
              <Link href="/app/fidelidade">Abrir a fidelidade</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
      <div className="flex justify-end">
        <SubmitButton loading={pending}>Salvar</SubmitButton>
      </div>
    </form>
  );
}

const PERMISSION_TEXT: { key: keyof PermissionSettingsInput; label: string; description: string }[] = [
  { key: "barbersSeeClientPhone", label: "Barbeiros veem o telefone dos clientes", description: "Desligado, o barbeiro vê nome e ficha, mas não o WhatsApp." },
  { key: "barbersCanCheckout", label: "Barbeiros podem fechar comandas e receber", description: "Útil quando não há recepção." },
  { key: "barbersCanBlockTime", label: "Barbeiros podem bloquear a própria agenda", description: "Almoço, compromissos e folgas." },
  { key: "barbersSeeTotalRevenue", label: "Barbeiros veem o faturamento total da barbearia", description: "Desligado, cada um vê só os próprios números." },
];

export function PermissionSettingsForm({ initial }: { initial: PermissionSettingsInput }) {
  const form = useForm<PermissionSettingsInput>({ resolver: zodResolver(permissionSettingsSchema), defaultValues: initial });
  const { onSubmit, pending } = useActionForm(form, api.settings.savePermissionSettings);
  return (
    <form onSubmit={onSubmit}>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Equipe e permissões</CardTitle>
          <CardDescription>
            Administração vê tudo. Recepção cuida da agenda, clientes, comandas e caixa. Barbeiros veem a própria agenda, clientes e comissões. Ajuste o que os barbeiros podem fazer:
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-1">
          {PERMISSION_TEXT.map((p) => (
            <SwitchRow key={p.key} label={p.label} description={p.description}>
              <Controller control={form.control} name={p.key} render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
            </SwitchRow>
          ))}
          <div className="flex justify-end pt-2">
            <SubmitButton loading={pending}>Salvar permissões</SubmitButton>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}

export function NotificationPrefsForm({ initial, types }: { initial: Record<string, boolean>; types: (keyof typeof notificationTypeLabels)[] }) {
  const [prefs, setPrefs] = useState(() => Object.fromEntries(types.map((t) => [t, initial[t] !== false])));
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Notificações</CardTitle>
        <CardDescription>Escolha quais avisos aparecem no sino para você. Vale só para a sua conta.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-1">
        {types.map((t) => (
          <SwitchRow key={t} label={notificationTypeLabels[t]}>
            <Switch checked={prefs[t]} onCheckedChange={(v) => setPrefs((p) => ({ ...p, [t]: v }))} aria-label={notificationTypeLabels[t]} />
          </SwitchRow>
        ))}
        <div className="flex justify-end pt-2">
          <SubmitButton
            type="button"
            loading={pending}
            onClick={() =>
              start(async () => {
                const r = await api.settings.saveNotificationPrefs(prefs);
                if (r.ok) toast.success(r.message);
                else toast.error(r.error);
              })
            }
          >
            Salvar preferências
          </SubmitButton>
        </div>
      </CardContent>
    </Card>
  );
}
