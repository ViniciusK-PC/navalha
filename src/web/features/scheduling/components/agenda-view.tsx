"use client";

import {
  Ban,
  Cake,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Crown,
  ListPlus,
  Lock,
  Plus,
  Sparkles,
  StickyNote,
  TriangleAlert,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { PageHeader } from "@/web/components/common/page-header";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { timeOffReasonLabels, weekdayShortLabels } from "@/shared/i18n/pt-BR";
import { cn } from "@/web/lib/utils";
import type { PickedClient } from "@/web/features/clients/components/client-picker";
import type { AgendaAppointment } from "@/api/modules/scheduling/queries";
import { appointmentStatusLabels } from "@/shared/schemas/scheduling";
import { AppointmentSheet } from "@/web/features/scheduling/components/appointment-sheet";
import { BlockDialog } from "@/web/features/scheduling/components/block-dialog";
import { NewAppointmentSheet, type NewAppointmentDefaults, type ServiceOption, type StaffOption } from "@/web/features/scheduling/components/new-appointment-sheet";
import { WaitlistSheet, type WaitlistEntry } from "@/web/features/scheduling/components/waitlist-sheet";
import { api } from "@/web/api/browser";

const PX_PER_MIN = 1.4;
const TZ = "America/Sao_Paulo";

type Block = { id: string; staffMemberId: string; startsAt: string; endsAt: string; reason: string; note: string | null; weekly: boolean };
type Hours = { weekday: number; startTime: string; endTime: string };

function minutesSP(iso: string): number {
  const [h, m] = new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour12: false }).split(":").map(Number);
  return h * 60 + m;
}
function dateSP(iso: string | Date): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
}
function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function fmt(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}
function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}
function shiftDate(date: string, days: number): string {
  return new Date(new Date(`${date}T12:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

const statusStyle: Record<string, string> = {
  scheduled: "bg-card",
  confirmed: "bg-info-soft",
  arrived: "bg-violet-100 dark:bg-violet-950",
  in_progress: "bg-primary-soft",
  completed: "bg-success-soft",
  no_show: "bg-destructive-soft opacity-70",
  cancelled: "bg-muted opacity-50 line-through",
};

export function AgendaView({
  date,
  view,
  days,
  staff,
  columnsStaffIds,
  appointments,
  blocks,
  openingHours,
  workingHours,
  waitlist,
  services,
  slotIntervalMin,
  canManageAll,
  ownStaffId,
  canOpenOrder,
  prefillClient,
}: {
  date: string;
  view: "dia" | "semana";
  days: string[];
  staff: StaffOption[];
  columnsStaffIds: string[];
  appointments: AgendaAppointment[];
  blocks: Block[];
  openingHours: Hours[];
  workingHours: (Hours & { staffMemberId: string })[];
  waitlist: WaitlistEntry[];
  services: ServiceOption[];
  slotIntervalMin: number;
  canManageAll: boolean;
  ownStaffId: string | null;
  canOpenOrder: boolean;
  prefillClient: PickedClient | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [navPending, startNav] = useTransition();
  const today = dateSP(new Date());
  const [now, setNow] = useState(() => Date.now());
  const [mobileStaff, setMobileStaff] = useState(columnsStaffIds[0] ?? "");
  const [newOpen, setNewOpen] = useState(false);
  const [newDefaults, setNewDefaults] = useState<NewAppointmentDefaults>({ date });
  const [selected, setSelected] = useState<AgendaAppointment | null>(null);
  const [blockOpen, setBlockOpen] = useState(params.get("bloquear") === "1");
  const [waitOpen, setWaitOpen] = useState(params.get("espera") === "1");
  const [blockToRemove, setBlockToRemove] = useState<Block | null>(null);
  const [drop, setDrop] = useState<{ appt: AgendaAppointment; staffId: string; date: string; minute: number } | null>(null);
  const grabOffset = useRef(0);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Abre o agendamento com o cliente já escolhido (vindo da ficha do cliente).
  useEffect(() => {
    if (prefillClient) {
      setNewDefaults({ date, client: prefillClient, staffMemberId: ownStaffId ?? undefined });
      setNewOpen(true);
    }
  }, [prefillClient, date, ownStaffId]);

  // Atalho "+ Novo › Agendamento".
  useEffect(() => {
    if (params.get("novo") === "1") {
      setNewDefaults({ date, staffMemberId: ownStaffId ?? undefined });
      setNewOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mantém a seleção atualizada quando a página recarrega os dados.
  useEffect(() => {
    if (selected) setSelected(appointments.find((a) => a.id === selected.id) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments]);

  function go(updates: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    next.delete("cliente");
    next.delete("espera");
    next.delete("novo");
    next.delete("bloquear");
    startNav(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  const columns = useMemo(() => {
    if (view === "semana") {
      const staffId = columnsStaffIds[0];
      return days.map((d) => ({ key: d, staffId, date: d }));
    }
    return columnsStaffIds.map((id) => ({ key: id, staffId: id, date }));
  }, [view, days, columnsStaffIds, date]);

  // Faixa de horas exibida: horário de funcionamento dos dias, ampliada se houver agendamentos fora dele.
  const [startMin, endMin] = useMemo(() => {
    const weekdays = new Set(days.map(weekdayOf));
    const rows = openingHours.filter((h) => weekdays.has(h.weekday));
    let s = rows.length ? Math.min(...rows.map((r) => toMin(r.startTime))) : 8 * 60;
    let e = rows.length ? Math.max(...rows.map((r) => toMin(r.endTime))) : 20 * 60;
    for (const a of appointments) {
      s = Math.min(s, minutesSP(a.startsAt));
      e = Math.max(e, minutesSP(a.endsAt));
    }
    return [Math.floor(s / 60) * 60, Math.min(24 * 60, Math.ceil(e / 60) * 60)];
  }, [days, openingHours, appointments]);

  const height = (endMin - startMin) * PX_PER_MIN;
  const hours = Array.from({ length: (endMin - startMin) / 60 + 1 }, (_, i) => startMin + i * 60);
  const staffById = new Map(staff.map((s) => [s.id, s]));

  function canManage(staffId: string) {
    return canManageAll || ownStaffId === staffId;
  }

  function minuteFromEvent(e: React.MouseEvent | React.DragEvent, el: HTMLElement, offset = 0) {
    const rect = el.getBoundingClientRect();
    const raw = startMin + (e.clientY - rect.top - offset) / PX_PER_MIN;
    const step = Math.max(5, slotIntervalMin);
    return Math.max(startMin, Math.min(endMin - step, Math.round(raw / step) * step));
  }

  function nonWorking(staffId: string, d: string): [number, number][] {
    const wd = weekdayOf(d);
    const work = workingHours
      .filter((h) => h.staffMemberId === staffId && h.weekday === wd)
      .map((h) => [toMin(h.startTime), toMin(h.endTime)] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const gaps: [number, number][] = [];
    let cursor = startMin;
    for (const [s, e] of work) {
      if (s > cursor) gaps.push([cursor, s]);
      cursor = Math.max(cursor, e);
    }
    if (cursor < endMin) gaps.push([cursor, endMin]);
    return gaps;
  }

  const visibleColumns = columns.filter((c) => view === "semana" || c.staffId === mobileStaff);
  const step = view === "dia" ? 1 : 7;
  const label =
    view === "dia"
      ? new Date(`${date}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
      : `${new Date(`${days[0]}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" })} – ${new Date(`${days[6]}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" })}`;

  return (
    <>
      <PageHeader
        title="Agenda"
        description={canManageAll ? "Agendamentos de todos os profissionais." : "Seus agendamentos."}
        actions={
          <>
            {canManageAll && (
              <Button variant="outline" onClick={() => setWaitOpen(true)}>
                <ListPlus className="size-4" /> Lista de espera {waitlist.length > 0 && `(${waitlist.length})`}
              </Button>
            )}
            <Button variant="outline" onClick={() => setBlockOpen(true)}>
              <Lock className="size-4" /> Bloquear horário
            </Button>
            <Button
              onClick={() => {
                setNewDefaults({ date, staffMemberId: view === "semana" ? columnsStaffIds[0] : (ownStaffId ?? undefined) });
                setNewOpen(true);
              }}
            >
              <Plus className="size-4" /> Novo agendamento
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2" aria-busy={navPending}>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Anterior" onClick={() => go({ data: shiftDate(date, -step) })}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button variant="outline" onClick={() => go({ data: today })}>
            Hoje
          </Button>
          <Button variant="outline" size="icon" aria-label="Próximo" onClick={() => go({ data: shiftDate(date, step) })}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <Input
          type="date"
          value={date}
          onChange={(e) => e.target.value && go({ data: e.target.value })}
          className="w-auto bg-card"
          aria-label="Escolher data"
        />
        <p className="text-sm font-medium capitalize">{label}</p>
        <div className="ml-auto flex items-center gap-2">
          {view === "semana" && staff.length > 1 && (
            <Select value={columnsStaffIds[0]} onValueChange={(v) => go({ barbeiro: v })}>
              <SelectTrigger className="w-44 bg-card" aria-label="Profissional">
                <SelectValue />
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
          <div className="flex rounded-[10px] border bg-card p-0.5" role="tablist" aria-label="Visualização">
            {(["dia", "semana"] as const).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => go({ visao: v })}
                className={cn("rounded-[8px] px-3 py-1.5 text-sm", view === v && "bg-primary text-primary-foreground font-medium")}
              >
                {v === "dia" ? "Dia" : "Semana"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {staff.length === 0 ? (
        <div className="rounded-[14px] border border-dashed bg-card p-10 text-center">
          <CalendarDays className="mx-auto mb-3 size-8 text-muted-foreground" />
          <p className="font-medium">Nenhum barbeiro ativo</p>
          <p className="text-sm text-muted-foreground">Cadastre os barbeiros em Equipe para montar a agenda.</p>
        </div>
      ) : (
        <>
          {/* Celular: escolher o profissional exibido */}
          {view === "dia" && columns.length > 1 && (
            <div className="mb-3 flex gap-2 overflow-x-auto pb-1 md:hidden">
              {columns.map((c) => {
                const s = staffById.get(c.staffId);
                return (
                  <button
                    key={c.key}
                    onClick={() => setMobileStaff(c.staffId)}
                    className={cn(
                      "flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
                      mobileStaff === c.staffId && "border-primary bg-primary-soft font-medium",
                    )}
                  >
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: s?.calendarColor }} />
                    {s?.nickname || s?.fullName.split(" ")[0]}
                  </button>
                );
              })}
            </div>
          )}

          <div className="overflow-x-auto rounded-[14px] border bg-card">
            <div
              className="grid min-w-full"
              style={{ gridTemplateColumns: `56px repeat(${columns.length}, minmax(150px, 1fr))` }}
            >
              {/* Cabeçalho */}
              <div className="sticky left-0 z-20 border-b bg-card" />
              {columns.map((c) => {
                const s = staffById.get(c.staffId);
                const isToday = c.date === today;
                return (
                  <div
                    key={c.key}
                    className={cn(
                      "border-b border-l px-2 py-2 text-center text-sm",
                      view === "dia" && c.staffId !== mobileStaff && "hidden md:block",
                    )}
                  >
                    {view === "dia" ? (
                      <span className="inline-flex items-center gap-2 font-medium">
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: s?.calendarColor }} />
                        {s?.nickname || s?.fullName}
                      </span>
                    ) : (
                      <span className={cn("font-medium", isToday && "text-accent-text")}>
                        {weekdayShortLabels[weekdayOf(c.date)]} {c.date.slice(8)}/{c.date.slice(5, 7)}
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Coluna de horas */}
              <div className="sticky left-0 z-10 bg-card" style={{ height }}>
                {hours.map((h) => (
                  <div
                    key={h}
                    className="absolute w-14 -translate-y-2 pr-2 text-right text-xs text-muted-foreground tabular-nums"
                    style={{ top: (h - startMin) * PX_PER_MIN }}
                  >
                    {h < endMin ? fmt(h) : ""}
                  </div>
                ))}
              </div>

              {columns.map((c) => {
                const colAppts = appointments.filter((a) => a.staffMemberId === c.staffId && dateSP(a.startsAt) === c.date);
                const colBlocks = blocks.filter((b) => b.staffMemberId === c.staffId && dateSP(b.startsAt) === c.date);
                const nowMin = minutesSP(new Date(now).toISOString());
                return (
                  <div
                    key={c.key}
                    className={cn(
                      "relative border-l",
                      view === "dia" && c.staffId !== mobileStaff && "hidden md:block",
                      canManage(c.staffId) && "cursor-cell",
                    )}
                    style={{ height }}
                    onClick={(e) => {
                      if (e.target !== e.currentTarget || !canManage(c.staffId)) return;
                      setNewDefaults({ date: c.date, staffMemberId: c.staffId, time: fmt(minuteFromEvent(e, e.currentTarget)) });
                      setNewOpen(true);
                    }}
                    onDragOver={(e) => canManage(c.staffId) && e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData("text/plain");
                      const appt = appointments.find((a) => a.id === id);
                      if (!appt || !canManage(c.staffId)) return;
                      setDrop({ appt, staffId: c.staffId, date: c.date, minute: minuteFromEvent(e, e.currentTarget, grabOffset.current) });
                    }}
                  >
                    {/* Linhas de hora e meia hora */}
                    {hours.map((h) => (
                      <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-border/70" style={{ top: (h - startMin) * PX_PER_MIN }} />
                    ))}
                    {hours.slice(0, -1).map((h) => (
                      <div
                        key={`h${h}`}
                        className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border/40"
                        style={{ top: (h + 30 - startMin) * PX_PER_MIN }}
                      />
                    ))}
                    {/* Fora do expediente */}
                    {nonWorking(c.staffId, c.date).map(([s, e]) => (
                      <div
                        key={`nw${s}`}
                        className="pointer-events-none absolute inset-x-0 bg-muted/60"
                        style={{ top: (s - startMin) * PX_PER_MIN, height: (e - s) * PX_PER_MIN }}
                      />
                    ))}
                    {/* Bloqueios e ausências */}
                    {colBlocks.map((b) => {
                      const s = Math.max(startMin, minutesSP(b.startsAt));
                      const e = Math.min(endMin, minutesSP(b.endsAt) || endMin);
                      return (
                        <button
                          key={`${b.id}${b.startsAt}`}
                          type="button"
                          onClick={() => canManage(c.staffId) && setBlockToRemove(b)}
                          className="absolute inset-x-1 overflow-hidden rounded-md border border-dashed bg-[repeating-linear-gradient(45deg,var(--muted),var(--muted)_6px,transparent_6px,transparent_12px)] px-2 py-1 text-left text-xs text-muted-foreground"
                          style={{ top: (s - startMin) * PX_PER_MIN, height: Math.max(18, (e - s) * PX_PER_MIN) }}
                        >
                          <Ban className="mr-1 inline size-3" />
                          {timeOffReasonLabels[b.reason as keyof typeof timeOffReasonLabels]}
                          {b.note && ` · ${b.note}`}
                        </button>
                      );
                    })}
                    {/* Agendamentos */}
                    {colAppts.map((a) => {
                      const s = minutesSP(a.startsAt);
                      const e = minutesSP(a.endsAt) || 24 * 60;
                      const h = Math.max(22, (e - s) * PX_PER_MIN - 2);
                      const color = staffById.get(a.staffMemberId)?.calendarColor;
                      const draggable = canManage(a.staffMemberId) && ["scheduled", "confirmed", "arrived"].includes(a.status);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          draggable={draggable}
                          onDragStart={(ev) => {
                            ev.dataTransfer.setData("text/plain", a.id);
                            grabOffset.current = ev.clientY - (ev.currentTarget as HTMLElement).getBoundingClientRect().top;
                          }}
                          onClick={() => setSelected(a)}
                          className={cn(
                            "absolute inset-x-1 z-[1] overflow-hidden rounded-md border border-l-4 px-2 py-1 text-left text-xs shadow-xs transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring",
                            statusStyle[a.status],
                          )}
                          style={{ top: (s - startMin) * PX_PER_MIN + 1, height: h, borderLeftColor: color }}
                          title={`${a.clientName} · ${appointmentStatusLabels[a.status as keyof typeof appointmentStatusLabels]}`}
                        >
                          <span className="flex items-center gap-1 font-semibold">
                            <span className="truncate">{a.clientName}</span>
                            {a.isSubscriber && <Crown className="size-3 shrink-0 text-accent-text" aria-label="Assinante" />}
                            {a.firstVisit && <Sparkles className="size-3 shrink-0 text-info" aria-label="Primeira visita" />}
                            {a.birthday && <Cake className="size-3 shrink-0 text-violet-600" aria-label="Aniversário" />}
                            {a.internalNotes && <StickyNote className="size-3 shrink-0" aria-label="Nota interna" />}
                            {a.noShowCount >= 2 && <TriangleAlert className="size-3 shrink-0 text-destructive" aria-label="Faltas anteriores" />}
                          </span>
                          {h > 34 && (
                            <span className="block truncate text-muted-foreground tabular-nums">
                              {fmt(s)}–{fmt(e)} · {a.services.join(" + ")}
                            </span>
                          )}
                        </button>
                      );
                    })}
                    {/* Agora */}
                    {c.date === today && nowMin >= startMin && nowMin <= endMin && (
                      <div className="pointer-events-none absolute inset-x-0 z-[2] border-t-2 border-destructive" style={{ top: (nowMin - startMin) * PX_PER_MIN }}>
                        <span className="absolute -left-1 -top-1.5 size-3 rounded-full bg-destructive" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Clique em um horário vazio para agendar. No computador, arraste um agendamento para movê-lo.
          </p>
        </>
      )}

      <NewAppointmentSheet
        open={newOpen}
        onOpenChange={setNewOpen}
        defaults={newDefaults}
        services={services}
        staff={canManageAll ? staff : staff.filter((s) => s.id === ownStaffId)}
        onCreated={() => router.refresh()}
      />
      <AppointmentSheet
        appointment={selected}
        staff={staff}
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
        canManage={!!selected && canManage(selected.staffMemberId)}
        canOpenOrder={canOpenOrder}
      />
      <BlockDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        staff={canManageAll ? staff : staff.filter((s) => s.id === ownStaffId)}
        date={date}
      />
      {canManageAll && (
        <WaitlistSheet open={waitOpen} onOpenChange={setWaitOpen} entries={waitlist} date={date} services={services} staff={staff} />
      )}
      <ConfirmDialog
        open={!!blockToRemove}
        onOpenChange={(o) => !o && setBlockToRemove(null)}
        title="Remover este bloqueio?"
        description={
          blockToRemove?.weekly
            ? "É um bloqueio semanal: ele será removido de todas as semanas."
            : "O horário volta a ficar disponível para agendamentos."
        }
        confirmLabel="Remover bloqueio"
        destructive
        onConfirm={async () => {
          if (!blockToRemove) return;
          const r = await api.scheduling.removeBlock(blockToRemove.id);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        }}
      />
      <ConfirmDialog
        open={!!drop}
        onOpenChange={(o) => !o && setDrop(null)}
        title="Mover agendamento?"
        description={
          drop &&
          `${drop.appt.clientName}: ${drop.date.split("-").reverse().join("/")} às ${fmt(drop.minute)} com ${
            staffById.get(drop.staffId)?.nickname || staffById.get(drop.staffId)?.fullName
          }.`
        }
        confirmLabel="Mover"
        onConfirm={async () => {
          if (!drop) return;
          const r = await api.scheduling.rescheduleAppointment({
            appointmentId: drop.appt.id,
            staffMemberId: drop.staffId,
            date: drop.date,
            time: fmt(drop.minute),
          });
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        }}
      />
    </>
  );
}
