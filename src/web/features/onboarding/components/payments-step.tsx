"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { Field } from "@/web/components/common/field";
import { Card, CardContent } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Switch } from "@/web/components/ui/switch";
import { useActionForm } from "@/web/hooks/use-action-form";
import { pixKeyTypeLabels } from "@/shared/i18n/pt-BR";
import { paymentsStepSchema, type PaymentsStepInput } from "@/shared/schemas/onboarding";
import type { WizardNav } from "@/web/features/onboarding/components/onboarding-wizard";
import { StepFooter } from "@/web/features/onboarding/components/step-footer";
import { api } from "@/web/api/browser";

export type PaymentsData = {
  methods: { id: string; label: string; feePercent: number; isActive: boolean }[];
  pixKeyType: string;
  pixKey: string;
  pixBeneficiaryName: string;
  pixCity: string;
};

export function PaymentsStep({ initial, nav }: { initial: PaymentsData; nav: WizardNav }) {
  const labels = new Map(initial.methods.map((m) => [m.id, m.label]));
  const form = useForm<PaymentsStepInput>({
    resolver: zodResolver(paymentsStepSchema),
    defaultValues: {
      methods: initial.methods.map(({ id, feePercent, isActive }) => ({ id, feePercent, isActive })),
      pixKeyType: initial.pixKeyType as PaymentsStepInput["pixKeyType"],
      pixKey: initial.pixKey,
      pixBeneficiaryName: initial.pixBeneficiaryName,
      pixCity: initial.pixCity,
    },
  });
  const { fields } = useFieldArray({ control: form.control, name: "methods" });
  const { onSubmit, pending } = useActionForm(form, api.onboarding.savePaymentsStep, { onSuccess: nav.next });
  const errors = form.formState.errors;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <Card>
        <CardContent className="p-5 sm:p-6">
          <p className="text-sm font-medium">Formas de pagamento</p>
          <p className="mb-4 text-sm text-muted-foreground">
            A taxa da maquininha é usada para calcular o lucro real e, se você quiser, a comissão líquida.
          </p>
          <div className="divide-y rounded-[10px] border">
            {fields.map((field, i) => (
              <div key={field.id} className="flex items-center gap-3 px-3 py-2.5">
                <Controller
                  control={form.control}
                  name={`methods.${i}.isActive`}
                  render={({ field: c }) => (
                    <Switch checked={c.value} onCheckedChange={c.onChange} aria-label={`Aceitar ${labels.get(field.id)}`} />
                  )}
                />
                <span className="flex-1 text-sm">{labels.get(field.id)}</span>
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    max={100}
                    inputMode="decimal"
                    className="h-9 w-20 text-right tabular-nums"
                    aria-label={`Taxa de ${labels.get(field.id)} (%)`}
                    {...form.register(`methods.${i}.feePercent`)}
                  />
                  <span className="text-sm text-muted-foreground">%</span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-4 p-5 sm:p-6">
          <div>
            <p className="text-sm font-medium">Chave Pix (opcional)</p>
            <p className="text-sm text-muted-foreground">
              Usada para gerar o QR Code Pix na hora de receber e nas cobranças do clube.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <Field label="Tipo da chave" error={errors.pixKeyType?.message}>
              <Controller
                control={form.control}
                name="pixKeyType"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(pixKeyTypeLabels).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field label="Chave" htmlFor="pixKey" error={errors.pixKey?.message}>
              <Input id="pixKey" {...form.register("pixKey")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Nome do recebedor"
              htmlFor="pixBeneficiaryName"
              error={errors.pixBeneficiaryName?.message}
              hint="Até 25 caracteres, como aparece no banco."
            >
              <Input id="pixBeneficiaryName" maxLength={25} {...form.register("pixBeneficiaryName")} />
            </Field>
            <Field label="Cidade" htmlFor="pixCity" error={errors.pixCity?.message} hint="Até 15 caracteres.">
              <Input id="pixCity" maxLength={15} {...form.register("pixCity")} />
            </Field>
          </div>
        </CardContent>
      </Card>

      <StepFooter nav={nav} pending={pending} />
    </form>
  );
}
