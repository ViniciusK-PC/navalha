"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { Button } from "@/web/components/ui/button";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/web/components/ui/sheet";
import { Textarea } from "@/web/components/ui/textarea";
import { formatCurrency, formatDuration } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { ClientPicker, type PickedClient } from "@/web/features/clients/components/client-picker";
import { api } from "@/web/api/browser";

export type ServiceOption = { id: string; name: string; durationMin: number; priceCents: number };
export type StaffOption = { id: string; fullName: string; nickname: string | null; calendarColor: string };

export type NewAppointmentDefaults = { staffMemberId?: string; date: string; time?: string; client?: PickedClient | null };

export function NewAppointmentSheet({
  open,
  onOpenChange,
  defaults,
  services,
  staff,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaults: NewAppointmentDefaults;
  services: ServiceOption[];
  staff: StaffOption[];
  onCreated?: (info: { id: string; manageUrl: string }) => void;
}) {
  const [client, setClient] = useState<PickedClient | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [staffId, setStaffId] = useState("");
  const [date, setDate] = useState(defaults.date);
  const [time, setTime] = useState("");
  const [manualTime, setManualTime] = useState(false);
  const [notes, setNotes] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [slots, setSlots] = useState<{ time: string; staffIds: string[] }[] | null>(null);
  const [loadingSlots, startSlots] = useTransition();
  const [saving, startSave] = useTransition();

  useEffect(() => {
    if (!open) return;
    setClient(defaults.client ?? null);
    setServiceIds([]);
    setStaffId(defaults.staffMemberId ?? staff[0]?.id ?? "");
    setDate(defaults.date);
    setTime(defaults.time ?? "");
    setManualTime(!!defaults.time);
    setNotes("");
    setInternalNotes("");
    setConfirmed(false);
    setSlots(null);
  }, [open, defaults, staff]);

  useEffect(() => {
    if (!open || !serviceIds.length || !staffId || !date) {
      setSlots(null);
      return;
    }
    startSlots(async () => setSlots(await api.scheduling.getSlots({ date, serviceIds, staffMemberId: staffId })));
  }, [open, serviceIds, staffId, date]);

  const chosen = useMemo(() => services.filter((s) => serviceIds.includes(s.id)), [services, serviceIds]);
  const totalMin = chosen.reduce((n, s) => n + s.durationMin, 0);
  const totalCents = chosen.reduce((n, s) => n + s.priceCents, 0);
  const timeInSlots = !!slots?.some((s) => s.time === time);

  function submit() {
    if (!client) return toast.error("Escolha o cliente.");
    if (!serviceIds.length) return toast.error("Escolha pelo menos um serviço.");
    if (!time) return toast.error("Escolha o horário.");
    startSave(async () => {
      const r = await api.scheduling.createAppointment({
        clientId: client.id,
        staffMemberId: staffId,
        date,
        time,
        serviceIds,
        notes,
        internalNotes,
        confirmed,
      });
      if (r.ok) {
        toast.success(r.message);
        onOpenChange(false);
        onCreated?.(r.data);
      } else toast.error(r.error);
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>Novo agendamento</SheetTitle>
          <SheetDescription>Cliente, serviços, profissional e horário.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-5 p-4">
          <Field label="Cliente" required>
            <ClientPicker value={client} onChange={setClient} autoFocus />
          </Field>

          <div className="grid gap-2">
            <span className="text-sm font-medium">
              Serviços<span className="text-destructive">*</span>
            </span>
            <div className="grid max-h-56 gap-1 overflow-y-auto rounded-[10px] border p-2">
              {services.length === 0 && <p className="p-2 text-sm text-muted-foreground">Cadastre serviços primeiro.</p>}
              {services.map((s) => (
                <label key={s.id} className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                  <Checkbox
                    checked={serviceIds.includes(s.id)}
                    onCheckedChange={(v) => setServiceIds((ids) => (v ? [...ids, s.id] : ids.filter((x) => x !== s.id)))}
                  />
                  <span className="flex-1">{s.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatDuration(s.durationMin)} · {formatCurrency(s.priceCents)}
                  </span>
                </label>
              ))}
            </div>
            {chosen.length > 0 && (
              <p className="text-sm text-muted-foreground tabular-nums">
                Total: {formatDuration(totalMin)} · {formatCurrency(totalCents)} (preços do barbeiro podem variar)
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Profissional" required>
              <Select value={staffId} onValueChange={setStaffId}>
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
            </Field>
            <Field label="Data" required>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>

          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">
                Horário<span className="text-destructive">*</span>
              </span>
              <button type="button" className="text-xs font-medium text-accent-text hover:underline" onClick={() => setManualTime((m) => !m)}>
                {manualTime ? "Ver horários livres" : "Digitar horário (encaixe)"}
              </button>
            </div>
            {manualTime ? (
              <div className="grid gap-1">
                <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-32" aria-label="Horário" />
                {time && slots && !timeInSlots && (
                  <p className="text-xs text-warning">
                    Fora dos horários livres calculados — o sistema só bloqueia se houver conflito com outro agendamento.
                  </p>
                )}
              </div>
            ) : !serviceIds.length ? (
              <p className="text-sm text-muted-foreground">Escolha os serviços para ver os horários livres.</p>
            ) : loadingSlots ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Calculando horários…
              </p>
            ) : slots && slots.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum horário livre neste dia para este profissional.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {slots?.map((s) => (
                  <button
                    key={s.time}
                    type="button"
                    onClick={() => setTime(s.time)}
                    className={cn(
                      "rounded-[8px] border px-2.5 py-1.5 text-sm tabular-nums hover:border-primary",
                      time === s.time && "border-primary bg-primary text-primary-foreground",
                    )}
                  >
                    {s.time}
                  </button>
                ))}
              </div>
            )}
          </div>

          <Field label="Observação (visível ao cliente)">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Field label="Nota interna" hint="Só a equipe vê.">
            <Textarea rows={2} value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} />
          </Field>
          <label className="flex items-center gap-3 text-sm">
            <Checkbox checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} />
            Já confirmado com o cliente
          </label>
        </div>
        <SheetFooter className="sticky bottom-0 flex-row justify-end border-t bg-background">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />} Agendar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
