"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import { useTransition } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { Card, CardContent } from "@/web/components/ui/card";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { useActionForm } from "@/web/hooks/use-action-form";
import { centsToInput, formatCurrency, formatDuration } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { servicesStepSchema, type ServicesStepInput } from "@/shared/schemas/onboarding";
import type { WizardNav } from "@/web/features/onboarding/components/onboarding-wizard";
import { StepFooter } from "@/web/features/onboarding/components/step-footer";
import { api } from "@/web/api/browser";

export type SuggestedService = {
  name: string;
  category: string;
  durationMin: number;
  priceCents: number;
  enabled: boolean;
};

export function ServicesStep({
  existing,
  suggestions,
  nav,
}: {
  existing: { name: string; priceCents: number; durationMin: number }[];
  suggestions: readonly SuggestedService[];
  nav: WizardNav;
}) {
  if (existing.length > 0) return <ExistingServices existing={existing} nav={nav} />;
  return <SuggestedServicesForm suggestions={suggestions} nav={nav} />;
}

function ExistingServices({
  existing,
  nav,
}: {
  existing: { name: string; priceCents: number; durationMin: number }[];
  nav: WizardNav;
}) {
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await api.onboarding.skipStep(3);
          if (r.ok) nav.next();
          else toast.error(r.error);
        });
      }}
    >
      <Card>
        <CardContent className="p-5 sm:p-6">
          <p className="mb-4 flex items-center gap-2 text-sm font-medium text-success">
            <CheckCircle2 className="size-4" /> Você já cadastrou {existing.length}{" "}
            {existing.length === 1 ? "serviço" : "serviços"}. Dá para editar depois em Serviços.
          </p>
          <ul className="divide-y">
            {existing.map((s) => (
              <li key={s.name} className="flex justify-between gap-4 py-2 text-sm">
                <span>{s.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatDuration(s.durationMin)} · {formatCurrency(s.priceCents)}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <StepFooter nav={{ ...nav, skip: undefined }} pending={pending} />
    </form>
  );
}

function SuggestedServicesForm({ suggestions, nav }: { suggestions: readonly SuggestedService[]; nav: WizardNav }) {
  const form = useForm<ServicesStepInput>({
    resolver: zodResolver(servicesStepSchema),
    defaultValues: {
      services: suggestions.map((s) => ({
        name: s.name,
        category: s.category,
        durationMin: s.durationMin,
        price: centsToInput(s.priceCents),
        enabled: s.enabled,
      })),
    },
  });
  const { fields } = useFieldArray({ control: form.control, name: "services" });
  const { onSubmit, pending } = useActionForm(form, api.onboarding.saveServicesStep, { onSuccess: nav.next });
  const errors = form.formState.errors.services;
  const values = form.watch("services");

  return (
    <form onSubmit={onSubmit} noValidate>
      <p className="mb-3 text-sm text-muted-foreground">
        Marque o que a sua barbearia oferece e ajuste duração e preço. Você poderá adicionar outros serviços depois.
      </p>
      <Card>
        <CardContent className="divide-y p-0">
          <div className="hidden grid-cols-[32px_1fr_110px_140px] gap-3 px-4 py-2 text-xs font-medium text-muted-foreground sm:grid">
            <span />
            <span>Serviço</span>
            <span>Duração (min)</span>
            <span>Preço</span>
          </div>
          {fields.map((field, i) => {
            const enabled = values?.[i]?.enabled;
            const rowError = errors?.[i];
            return (
              <div
                key={field.id}
                className={cn(
                  "grid grid-cols-[32px_1fr] items-center gap-3 px-4 py-3 sm:grid-cols-[32px_1fr_110px_140px]",
                  !enabled && "opacity-60",
                )}
              >
                <Controller
                  control={form.control}
                  name={`services.${i}.enabled`}
                  render={({ field: c }) => (
                    <Checkbox
                      checked={c.value}
                      onCheckedChange={(v) => c.onChange(v === true)}
                      aria-label={`Oferecer ${values?.[i]?.name}`}
                    />
                  )}
                />
                <div>
                  <Input aria-label="Nome do serviço" {...form.register(`services.${i}.name`)} />
                  {rowError?.name && <p className="mt-1 text-xs text-destructive">{rowError.name.message}</p>}
                </div>
                <div className="col-start-2 sm:col-start-auto">
                  <Input
                    type="number"
                    min={5}
                    step={5}
                    inputMode="numeric"
                    aria-label="Duração em minutos"
                    className="tabular-nums"
                    {...form.register(`services.${i}.durationMin`)}
                  />
                  {rowError?.durationMin && (
                    <p className="mt-1 text-xs text-destructive">{rowError.durationMin.message}</p>
                  )}
                </div>
                <div className="col-start-2 sm:col-start-auto">
                  <Controller
                    control={form.control}
                    name={`services.${i}.price`}
                    render={({ field: c }) => <MoneyInput aria-label="Preço" {...c} />}
                  />
                  {rowError?.price && <p className="mt-1 text-xs text-destructive">{rowError.price.message}</p>}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <StepFooter nav={nav} pending={pending} />
    </form>
  );
}
