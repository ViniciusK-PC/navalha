"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarOff, MailPlus, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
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
import { Switch } from "@/web/components/ui/switch";
import { Textarea } from "@/web/components/ui/textarea";
import { useActionForm } from "@/web/hooks/use-action-form";
import { centsToInput, formatCurrency, formatDate, formatDateTime, formatDuration, formatRelative } from "@/shared/format";
import { roleLabels, timeOffReasonLabels } from "@/shared/i18n/pt-BR";
import type { DayHours } from "@/shared/schemas/hours";
import { rowsToWeek } from "@/shared/schemas/hours";
import { WeeklyHoursEditor } from "@/web/features/hours/weekly-hours-editor";
import type { AccessInfo } from "@/api/modules/team/queries";
import {
  inviteSchema,
  staffServicesSchema,
  timeOffSchema,
  workingHoursSchema,
  type InviteInput,
  type StaffServicesInput,
  type TimeOffInput,
  type WorkingHoursInput,
} from "@/shared/schemas/team";
import { InviteSent } from "@/web/features/team/components/staff-form-sheet";
import { api } from "@/web/api/browser";

// ---------------- Jornada ----------------

export function HoursTab({ staffMemberId, days, canManage }: { staffMemberId: string; days: DayHours[]; canManage: boolean }) {
  const form = useForm<WorkingHoursInput>({ resolver: zodResolver(workingHoursSchema), defaultValues: { staffMemberId, days } });
  const { onSubmit, pending } = useActionForm(form, api.team.saveWorkingHours);
  const [copying, startCopy] = useTransition();
  const err = form.formState.errors.days;
  const firstError = Array.isArray(err) ? err.find(Boolean)?.message : err?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Dias e horários em que este profissional atende. Use dois intervalos para a pausa do almoço.
        </p>
        {canManage && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={copying}
            onClick={() =>
              startCopy(async () => {
                const rows = await api.team.getShopHours();
                form.setValue("days", rowsToWeek(rows), { shouldDirty: true });
                toast.info("Horário da barbearia copiado. Clique em Salvar jornada para confirmar.");
              })
            }
          >
            Copiar horário da barbearia
          </Button>
        )}
      </div>
      <fieldset disabled={!canManage} className="contents">
        <Controller
          control={form.control}
          name="days"
          render={({ field }) => <WeeklyHoursEditor value={field.value as DayHours[]} onChange={field.onChange} error={firstError} />}
        />
      </fieldset>
      {canManage && (
        <div className="flex justify-end">
          <SubmitButton loading={pending}>Salvar jornada</SubmitButton>
        </div>
      )}
    </form>
  );
}

// ---------------- Folgas e férias ----------------

type TimeOffRow = { id: string; startsAt: Date; endsAt: Date; reason: keyof typeof timeOffReasonLabels; note: string | null };

export function TimeOffTab({ staffMemberId, items, canManage }: { staffMemberId: string; items: TimeOffRow[]; canManage: boolean }) {
  const [open, setOpen] = useState(false);
  const [toRemove, setToRemove] = useState<TimeOffRow | null>(null);
  const now = Date.now();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Nesses períodos a agenda fica bloqueada para este profissional.</p>
        {canManage && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Registrar ausência
          </Button>
        )}
      </div>
      {items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
            <CalendarOff className="size-6 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Nenhuma folga ou férias registrada.</p>
          </CardContent>
        </Card>
      ) : (
        <Card className="divide-y p-0">
          {items.map((t) => {
            const past = t.endsAt.getTime() < now;
            return (
              <div key={t.id} className="flex items-center gap-3 p-3 sm:p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {timeOffReasonLabels[t.reason]}
                    {past && <span className="ml-2 text-xs font-normal text-muted-foreground">encerrada</span>}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(t.startsAt)} até {formatDateTime(t.endsAt)}
                    {t.note && ` · ${t.note}`}
                  </p>
                </div>
                {canManage && (
                  <Button variant="ghost" size="icon-sm" onClick={() => setToRemove(t)} aria-label="Remover ausência">
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            );
          })}
        </Card>
      )}
      <TimeOffDialog open={open} onOpenChange={setOpen} staffMemberId={staffMemberId} />
      <ConfirmDialog
        open={!!toRemove}
        onOpenChange={(o) => !o && setToRemove(null)}
        title="Remover esta ausência?"
        description="Os horários voltam a ficar disponíveis na agenda."
        confirmLabel="Remover"
        destructive
        onConfirm={async () => {
          if (!toRemove) return;
          const r = await api.team.removeTimeOff(toRemove.id);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        }}
      />
    </div>
  );
}

function TimeOffDialog({
  open,
  onOpenChange,
  staffMemberId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  staffMemberId: string;
}) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const form = useForm<TimeOffInput>({
    resolver: zodResolver(timeOffSchema),
    defaultValues: { staffMemberId, startDate: today, endDate: today, startTime: "12:00", endTime: "13:00", allDay: true, reason: "day_off", note: "" },
  });
  const { onSubmit, pending } = useActionForm(form, api.team.addTimeOff, { onSuccess: () => onOpenChange(false) });
  const allDay = form.watch("allDay");
  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar ausência</DialogTitle>
          <DialogDescription>Folga, férias, compromisso ou outro bloqueio de agenda.</DialogDescription>
        </DialogHeader>
        <form id="time-off-form" onSubmit={onSubmit} noValidate className="grid gap-4">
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
                    {Object.entries(timeOffReasonLabels).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <label className="flex items-center justify-between gap-4 text-sm">
            Dia inteiro
            <Controller control={form.control} name="allDay" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início" error={errors.startDate?.message}>
              <Input type="date" {...form.register("startDate")} />
            </Field>
            {!allDay && (
              <Field label="Hora de início">
                <Input type="time" {...form.register("startTime")} />
              </Field>
            )}
            <Field label="Fim" error={errors.endDate?.message}>
              <Input type="date" {...form.register("endDate")} />
            </Field>
            {!allDay && (
              <Field label="Hora de fim">
                <Input type="time" {...form.register("endTime")} />
              </Field>
            )}
          </div>
          <Field label="Observação" error={errors.note?.message}>
            <Textarea rows={2} {...form.register("note")} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <SubmitButton form="time-off-form" loading={pending}>
            Registrar
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Serviços ----------------

type ServiceOption = { id: string; name: string; durationMin: number; priceCents: number; isActive: boolean };
type Link = { serviceId: string; priceCents: number | null; durationMin: number | null };

export function ServicesTab({
  staffMemberId,
  services,
  links,
  canManage,
}: {
  staffMemberId: string;
  services: ServiceOption[];
  links: Link[];
  canManage: boolean;
}) {
  const byId = new Map(links.map((l) => [l.serviceId, l]));
  const form = useForm<StaffServicesInput>({
    resolver: zodResolver(staffServicesSchema),
    defaultValues: {
      staffMemberId,
      services: services.map((s) => {
        const l = byId.get(s.id);
        return {
          serviceId: s.id,
          enabled: !!l,
          price: l?.priceCents ? centsToInput(l.priceCents) : "",
          durationMin: l?.durationMin ?? "",
        };
      }),
    },
  });
  const { fields } = useFieldArray({ control: form.control, name: "services" });
  const { onSubmit, pending } = useActionForm(form, api.team.saveStaffServices);
  const values = form.watch("services");

  if (services.length === 0) {
    return <p className="text-sm text-muted-foreground">Cadastre serviços na página Serviços para vinculá-los aqui.</p>;
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Marque o que este profissional realiza. Preço e duração próprios são opcionais.
      </p>
      <Card className="divide-y p-0">
        {fields.map((f, i) => {
          const s = services[i];
          const enabled = values?.[i]?.enabled;
          return (
            <div key={f.id} className="grid gap-2 p-3 sm:grid-cols-[1fr_150px_130px] sm:items-center sm:p-4">
              <label className="flex items-center gap-3">
                <Controller
                  control={form.control}
                  name={`services.${i}.enabled`}
                  render={({ field }) => (
                    <Checkbox checked={field.value} disabled={!canManage} onCheckedChange={(v) => field.onChange(v === true)} />
                  )}
                />
                <span>
                  <span className="block text-sm font-medium">
                    {s.name}
                    {!s.isActive && <span className="font-normal text-muted-foreground"> (inativo)</span>}
                  </span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    Padrão: {formatDuration(s.durationMin)} · {formatCurrency(s.priceCents)}
                  </span>
                </span>
              </label>
              {enabled && (
                <>
                  <Controller
                    control={form.control}
                    name={`services.${i}.price`}
                    render={({ field }) => (
                      <MoneyInput placeholder="Preço padrão" aria-label="Preço próprio" disabled={!canManage} {...field} value={field.value ?? ""} />
                    )}
                  />
                  <Input
                    type="number"
                    min={5}
                    step={5}
                    placeholder="Duração padrão"
                    aria-label="Duração própria (min)"
                    disabled={!canManage}
                    {...form.register(`services.${i}.durationMin`)}
                  />
                </>
              )}
            </div>
          );
        })}
      </Card>
      {canManage && (
        <div className="flex justify-end">
          <SubmitButton loading={pending}>Salvar serviços</SubmitButton>
        </div>
      )}
    </form>
  );
}

// ---------------- Acesso ----------------

export function AccessTab({
  staffMemberId,
  access,
  defaultEmail,
  isBarber,
  canManage,
  isOwner,
}: {
  staffMemberId: string;
  access: AccessInfo;
  defaultEmail: string;
  isBarber: boolean;
  canManage: boolean;
  isOwner: boolean;
}) {
  const [link, setLink] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [rolePending, startRole] = useTransition();
  const form = useForm<InviteInput>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { staffMemberId, email: defaultEmail, role: isBarber ? "barber" : "receptionist" },
  });
  const { onSubmit, pending } = useActionForm(form, api.team.sendInvite, { onSuccess: (d) => setLink(d.link) });

  if (link) {
    return (
      <Card>
        <CardContent className="p-0">
          <InviteSent link={link} onClose={() => setLink(null)} />
        </CardContent>
      </Card>
    );
  }

  if (access.kind === "member") {
    return (
      <Card>
        <CardContent className="grid gap-4 p-5">
          <div>
            <p className="font-medium">
              {access.status === "disabled" ? "Acesso desativado" : "Tem acesso ao sistema"}
            </p>
            <p className="text-sm text-muted-foreground">Entra com o e-mail {access.email}.</p>
          </div>
          {canManage && !access.isOwner && access.status !== "disabled" ? (
            <Field label="Função no sistema" hint="Define o que essa pessoa pode ver e fazer.">
              <Select
                value={access.role}
                disabled={rolePending}
                onValueChange={(v) =>
                  startRole(async () => {
                    const r = await api.team.changeMemberRole(staffMemberId, v as "admin" | "receptionist" | "barber");
                    if (r.ok) toast.success(r.message);
                    else toast.error(r.error);
                  })
                }
              >
                <SelectTrigger className="w-full sm:w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="barber">{roleLabels.barber}</SelectItem>
                  <SelectItem value="receptionist">{roleLabels.receptionist}</SelectItem>
                  {(isOwner || access.role === "admin") && <SelectItem value="admin">{roleLabels.admin}</SelectItem>}
                </SelectContent>
              </Select>
            </Field>
          ) : (
            <p className="text-sm">
              Função: <strong>{access.isOwner ? "Dono (Administrador)" : roleLabels[access.role]}</strong>
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="grid gap-4 p-5">
        {access.kind === "invited" ? (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-medium">Convite pendente</p>
              <p className="text-sm text-muted-foreground">
                Enviado para {access.email} como {roleLabels[access.role]}. Expira {formatRelative(access.expiresAt)} (
                {formatDate(access.expiresAt)}).
              </p>
            </div>
            {canManage && (
              <Button variant="outline" size="sm" onClick={() => setRevoking(true)}>
                Cancelar convite
              </Button>
            )}
          </div>
        ) : (
          <div>
            <p className="font-medium">Sem acesso ao sistema</p>
            <p className="text-sm text-muted-foreground">
              Convide para que ele acesse a própria agenda, comissões e avaliações pelo celular.
            </p>
          </div>
        )}

        {canManage && (
          <form onSubmit={onSubmit} noValidate className="grid gap-3 border-t pt-4 sm:grid-cols-[1fr_200px_auto] sm:items-end">
            <Field label="E-mail" error={form.formState.errors.email?.message}>
              <Input type="email" inputMode="email" {...form.register("email")} />
            </Field>
            <Field label="Acesso como">
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="barber">{roleLabels.barber}</SelectItem>
                      <SelectItem value="receptionist">{roleLabels.receptionist}</SelectItem>
                      {isOwner && <SelectItem value="admin">{roleLabels.admin}</SelectItem>}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <SubmitButton loading={pending} loadingText="Enviando…">
              <MailPlus className="size-4" /> {access.kind === "invited" ? "Reenviar convite" : "Enviar convite"}
            </SubmitButton>
          </form>
        )}
      </CardContent>
      {access.kind === "invited" && (
        <ConfirmDialog
          open={revoking}
          onOpenChange={setRevoking}
          title="Cancelar este convite?"
          description="O link enviado deixa de funcionar. Você pode enviar um novo convite quando quiser."
          confirmLabel="Cancelar convite"
          destructive
          onConfirm={async () => {
            const r = await api.team.revokeInvitation(access.invitationId);
            if (r.ok) toast.success(r.message);
            else toast.error(r.error);
          }}
        />
      )}
    </Card>
  );
}

