"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { Card, CardContent } from "@/web/components/ui/card";
import { Label } from "@/web/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/web/components/ui/radio-group";
import { useActionForm } from "@/web/hooks/use-action-form";
import { operationModeLabels } from "@/shared/i18n/pt-BR";
import type { DayHours } from "@/shared/schemas/hours";
import { WeeklyHoursEditor } from "@/web/features/hours/weekly-hours-editor";
import { hoursStepSchema, type HoursStepInput } from "@/shared/schemas/onboarding";
import type { WizardNav } from "@/web/features/onboarding/components/onboarding-wizard";
import { StepFooter } from "@/web/features/onboarding/components/step-footer";
import { api } from "@/web/api/browser";

const modeHints = {
  appointments: "Clientes marcam horário pela agenda ou pela página online.",
  walk_in: "Clientes chegam e entram na fila, sem horário marcado.",
  both: "Atende com horário marcado e também encaixa quem chega.",
} as const;

export function HoursStep({
  initial,
  nav,
}: {
  initial: { days: DayHours[]; operationMode: "appointments" | "walk_in" | "both" };
  nav: WizardNav;
}) {
  const form = useForm<HoursStepInput>({ resolver: zodResolver(hoursStepSchema), defaultValues: initial });
  const { onSubmit, pending } = useActionForm(form, api.onboarding.saveHoursStep, { onSuccess: nav.next });
  const daysError = form.formState.errors.days;
  const firstDayError = Array.isArray(daysError) ? daysError.find(Boolean)?.message : daysError?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <Controller
        control={form.control}
        name="days"
        render={({ field }) => (
          <WeeklyHoursEditor value={field.value as DayHours[]} onChange={field.onChange} error={firstDayError} />
        )}
      />

      <Card>
        <CardContent className="p-5 sm:p-6">
          <p className="mb-3 text-sm font-medium">Como a barbearia atende?</p>
          <Controller
            control={form.control}
            name="operationMode"
            render={({ field }) => (
              <RadioGroup value={field.value} onValueChange={field.onChange} className="grid gap-3">
                {(Object.keys(operationModeLabels) as (keyof typeof operationModeLabels)[]).map((mode) => (
                  <Label
                    key={mode}
                    htmlFor={`mode-${mode}`}
                    className="flex cursor-pointer items-start gap-3 rounded-[10px] border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary-soft"
                  >
                    <RadioGroupItem id={`mode-${mode}`} value={mode} className="mt-0.5" />
                    <span>
                      <span className="block text-sm font-medium">{operationModeLabels[mode]}</span>
                      <span className="block text-sm text-muted-foreground">{modeHints[mode]}</span>
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            )}
          />
        </CardContent>
      </Card>

      <StepFooter nav={nav} pending={pending} />
    </form>
  );
}
