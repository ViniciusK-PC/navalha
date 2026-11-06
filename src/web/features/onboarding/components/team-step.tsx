"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, Users } from "lucide-react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { Switch } from "@/web/components/ui/switch";
import { useActionForm } from "@/web/hooks/use-action-form";
import { STAFF_COLORS } from "@/shared/organization-defaults";
import { teamStepSchema, type TeamStepInput } from "@/shared/schemas/onboarding";
import type { WizardNav } from "@/web/features/onboarding/components/onboarding-wizard";
import { StepFooter } from "@/web/features/onboarding/components/step-footer";
import { api } from "@/web/api/browser";

export function TeamStep({
  ownerHasStaff,
  otherStaff,
  nav,
}: {
  ownerHasStaff: boolean;
  otherStaff: string[];
  nav: WizardNav;
}) {
  const form = useForm<TeamStepInput>({
    resolver: zodResolver(teamStepSchema),
    defaultValues: { ownerIsBarber: true, ownerCommission: 100, members: [] },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "members" });
  const { onSubmit, pending } = useActionForm(form, api.onboarding.saveTeamStep, {
    onSuccess: (data) => {
      if (data.invited > 0) {
        toast.success(
          data.invited === 1 ? "Convite enviado por e-mail." : `${data.invited} convites enviados por e-mail.`,
        );
      }
      nav.next();
    },
  });
  const ownerIsBarber = form.watch("ownerIsBarber");
  const errors = form.formState.errors;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {!ownerHasStaff && (
        <Card>
          <CardContent className="grid gap-4 p-5 sm:p-6">
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">Eu também atendo como barbeiro</span>
                <span className="block text-sm text-muted-foreground">
                  Sua agenda aparece junto com a da equipe e na página de agendamento.
                </span>
              </span>
              <Controller
                control={form.control}
                name="ownerIsBarber"
                render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
              />
            </label>
            {ownerIsBarber && (
              <Field
                label="Sua comissão sobre serviços (%)"
                htmlFor="ownerCommission"
                error={errors.ownerCommission?.message}
                hint="Se a barbearia é sua, normalmente é 100%."
                className="max-w-[220px]"
              >
                <Input
                  id="ownerCommission"
                  type="number"
                  min={0}
                  max={100}
                  inputMode="decimal"
                  {...form.register("ownerCommission")}
                />
              </Field>
            )}
          </CardContent>
        </Card>
      )}

      {otherStaff.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Já cadastrados: <span className="text-foreground">{otherStaff.join(", ")}</span>.
        </p>
      )}

      <Card>
        <CardContent className="grid gap-4 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-accent-text" />
            <p className="text-sm font-medium">Barbeiros da equipe</p>
          </div>
          {fields.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Atende sozinho? Pode continuar. Se tem equipe, adicione cada barbeiro — com e-mail, enviamos um convite
              para ele acessar a própria agenda.
            </p>
          )}
          {fields.map((field, i) => {
            const rowErrors = errors.members?.[i];
            return (
              <div key={field.id} className="grid gap-3 rounded-[10px] border p-3 sm:grid-cols-[1fr_1fr_110px_auto] sm:items-end">
                <Field label="Nome" error={rowErrors?.fullName?.message} required>
                  <Input {...form.register(`members.${i}.fullName`)} />
                </Field>
                <Field label="E-mail (para convite)" error={rowErrors?.email?.message}>
                  <Input type="email" inputMode="email" {...form.register(`members.${i}.email`)} />
                </Field>
                <Field label="Comissão (%)" error={rowErrors?.commission?.message}>
                  <Input type="number" min={0} max={100} {...form.register(`members.${i}.commission`)} />
                </Field>
                <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)} aria-label="Remover barbeiro">
                  <Trash2 className="size-4" />
                </Button>
              </div>
            );
          })}
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            onClick={() =>
              append({
                fullName: "",
                email: "",
                commission: 50,
                color: STAFF_COLORS[(fields.length + 1) % STAFF_COLORS.length],
              })
            }
          >
            <Plus className="size-4" /> Adicionar barbeiro
          </Button>
          <p className="text-xs text-muted-foreground">
            Os horários de cada barbeiro começam iguais aos da barbearia e podem ser ajustados depois em Equipe.
          </p>
        </CardContent>
      </Card>

      <StepFooter nav={nav} pending={pending} />
    </form>
  );
}
