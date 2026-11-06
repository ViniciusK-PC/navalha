"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { Field } from "@/web/components/common/field";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Checkbox } from "@/web/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/web/components/ui/dialog";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { useActionForm } from "@/web/hooks/use-action-form";
import { blockSchema, type BlockInput } from "@/shared/schemas/scheduling";
import type { StaffOption } from "@/web/features/scheduling/components/new-appointment-sheet";
import { api } from "@/web/api/browser";

const reasons = { lunch: "Almoço", day_off: "Folga", appointment: "Compromisso", other: "Outro" } as const;

export function BlockDialog({
  open,
  onOpenChange,
  staff,
  date,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  staff: StaffOption[];
  date: string;
}) {
  const defaults: BlockInput = {
    staffMemberId: staff[0]?.id ?? "",
    date,
    start: "12:00",
    end: "13:00",
    reason: "lunch",
    note: "",
    recursWeekly: false,
  };
  const form = useForm<BlockInput>({ resolver: zodResolver(blockSchema), defaultValues: defaults });
  const { onSubmit, pending } = useActionForm(form, api.scheduling.blockTime, { onSuccess: () => onOpenChange(false) });
  const errors = form.formState.errors;

  useEffect(() => {
    if (open) form.reset(defaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bloquear horário</DialogTitle>
          <DialogDescription>Ninguém consegue agendar nesse intervalo.</DialogDescription>
        </DialogHeader>
        <form id="block-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Profissional" error={errors.staffMemberId?.message}>
              <Controller
                control={form.control}
                name="staffMemberId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Escolha" />
                    </SelectTrigger>
                    <SelectContent>
                      {staff.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.nickname || s.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field label="Motivo">
              <Controller
                control={form.control}
                name="reason"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(reasons).map(([v, l]) => (
                        <SelectItem key={v} value={v}>
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Data" error={errors.date?.message}>
              <Input type="date" {...form.register("date")} />
            </Field>
            <Field label="Início" error={errors.start?.message}>
              <Input type="time" {...form.register("start")} />
            </Field>
            <Field label="Fim" error={errors.end?.message}>
              <Input type="time" {...form.register("end")} />
            </Field>
          </div>
          <Field label="Observação">
            <Input {...form.register("note")} />
          </Field>
          <label className="flex items-center gap-3 text-sm">
            <Controller
              control={form.control}
              name="recursWeekly"
              render={({ field }) => <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />}
            />
            Repetir toda semana neste dia
          </label>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <SubmitButton form="block-form" loading={pending}>
            Bloquear
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
