"use client";

import {
  Cake,
  CalendarClock,
  Check,
  CircleCheck,
  CircleX,
  Copy,
  Crown,
  Loader2,
  MessageCircle,
  Play,
  Receipt,
  RotateCcw,
  Sparkles,
  UserCheck,
  UserX,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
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
import { Separator } from "@/web/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/web/components/ui/sheet";
import { Textarea } from "@/web/components/ui/textarea";
import { formatCurrency, formatDateTime, formatPhone, formatRelative, formatTime } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { whatsappLink } from "@/shared/whatsapp";
import type { AgendaAppointment } from "@/api/modules/scheduling/queries";
import { appointmentStatusLabels, appointmentStatusTone } from "@/shared/schemas/scheduling";
import type { StaffOption } from "@/web/features/scheduling/components/new-appointment-sheet";
import { api } from "@/web/api/browser";

type Detail = Awaited<ReturnType<typeof api.scheduling.loadAppointmentDetail>>;

const eventLabels: Record<string, string> = {
  created: "Agendamento criado",
  rescheduled: "Reagendado",
  status_changed: "Status alterado",
  confirmed_by_client: "Confirmado pelo cliente",
  cancelled_by_client: "Cancelado pelo cliente",
  rescheduled_by_client: "Reagendado pelo cliente",
};

export function AppointmentSheet({
  appointment,
  staff,
  open,
  onOpenChange,
  canManage,
  canOpenOrder,
}: {
  appointment: AgendaAppointment | null;
  staff: StaffOption[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
  canManage: boolean;
  canOpenOrder: boolean;
}) {
  const [detail, setDetail] = useState<Detail>(null);
  const [pending, start] = useTransition();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [rescheduling, setRescheduling] = useState(false);

  useEffect(() => {
    if (!open || !appointment) return;
    setDetail(null);
    void api.scheduling.loadAppointmentDetail(appointment.id).then(setDetail);
  }, [open, appointment]);

  if (!appointment) return null;
  const a = appointment;
  const staffMember = staff.find((s) => s.id === a.staffMemberId);
  const active = ["scheduled", "confirmed", "arrived", "in_progress"].includes(a.status);

  function setStatus(status: "scheduled" | "confirmed" | "arrived" | "in_progress" | "no_show" | "cancelled", why?: string) {
    start(async () => {
      const r = await api.scheduling.updateAppointmentStatus({ appointmentId: a.id, status, reason: why ?? "" });
      if (r.ok) {
        toast.success(r.message);
        if (status === "cancelled" || status === "no_show") onOpenChange(false);
      } else toast.error(r.error);
    });
  }

  function openWhatsapp(text: string | null | undefined) {
    if (!detail?.phone || !text) return;
    window.open(whatsappLink(detail.phone, text), "_blank", "noopener");
    void api.scheduling.logReminder(a.id);
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
          <SheetHeader className="border-b">
            <div className="flex items-center gap-2">
              <StatusBadge tone={appointmentStatusTone[a.status as keyof typeof appointmentStatusTone]}>
                {appointmentStatusLabels[a.status as keyof typeof appointmentStatusLabels]}
              </StatusBadge>
              {a.source === "online" && <StatusBadge tone="info">Online</StatusBadge>}
            </div>
            <SheetTitle className="text-xl">{a.clientName}</SheetTitle>
            <SheetDescription className="tabular-nums">
              {formatDateTime(a.startsAt)}–{formatTime(a.endsAt)} · {staffMember?.nickname || staffMember?.fullName}
            </SheetDescription>
          </SheetHeader>

          <div className="grid gap-4 p-4">
            <div className="flex flex-wrap gap-1.5">
              {a.isSubscriber && (
                <StatusBadge tone="gold">
                  <Crown className="size-3" /> Assinante
                </StatusBadge>
              )}
              {a.firstVisit && (
                <StatusBadge tone="info">
                  <Sparkles className="size-3" /> Primeira visita
                </StatusBadge>
              )}
              {a.birthday && (
                <StatusBadge tone="violet">
                  <Cake className="size-3" /> Aniversário
                </StatusBadge>
              )}
              {a.noShowCount >= 2 && <StatusBadge tone="danger">{a.noShowCount} faltas anteriores</StatusBadge>}
            </div>

            <div className="rounded-[10px] border p-3 text-sm">
              <p className="font-medium">{a.services.join(" + ")}</p>
              <p className="text-muted-foreground tabular-nums">{formatCurrency(a.totalCents)}</p>
              {a.clientPhone && <p className="mt-1 text-muted-foreground">{formatPhone(a.clientPhone)}</p>}
              {a.notes && <p className="mt-2">Obs.: {a.notes}</p>}
              {a.internalNotes && <p className="mt-1 text-warning">Nota interna: {a.internalNotes}</p>}
              <Link href={`/app/clientes/${a.clientId}`} className="mt-2 inline-block text-xs font-medium text-accent-text hover:underline">
                Ver ficha do cliente
              </Link>
            </div>

            {canManage && active && (
              <div className="grid grid-cols-2 gap-2">
                {a.status === "scheduled" && (
                  <ActionButton icon={Check} label="Confirmar" onClick={() => setStatus("confirmed")} disabled={pending} />
                )}
                {(a.status === "scheduled" || a.status === "confirmed") && (
                  <ActionButton icon={UserCheck} label="Cliente chegou" onClick={() => setStatus("arrived")} disabled={pending} />
                )}
                {a.status !== "in_progress" && (
                  <ActionButton icon={Play} label="Iniciar atendimento" onClick={() => setStatus("in_progress")} disabled={pending} />
                )}
                {canOpenOrder && (
                  <Button asChild variant="outline" className="justify-start">
                    <Link href={a.orderId ? `/app/comandas/${a.orderId}` : `/app/comandas?agendamento=${a.id}`}>
                      <Receipt className="size-4" /> {a.orderId ? "Ir para a comanda" : "Abrir comanda"}
                    </Link>
                  </Button>
                )}
                {a.status !== "in_progress" && (
                  <ActionButton icon={CalendarClock} label="Reagendar" onClick={() => setRescheduling(true)} disabled={pending} />
                )}
                {a.status !== "in_progress" && (
                  <ActionButton icon={UserX} label="Marcar falta" onClick={() => setStatus("no_show")} disabled={pending} />
                )}
                <ActionButton icon={CircleX} label="Cancelar" onClick={() => setCancelOpen(true)} disabled={pending} destructive />
              </div>
            )}
            {canManage && (a.status === "cancelled" || a.status === "no_show") && (
              <ActionButton icon={RotateCcw} label="Reativar agendamento" onClick={() => setStatus("scheduled")} disabled={pending} />
            )}
            {a.status === "completed" && a.orderId === null && canOpenOrder && (
              <p className="flex items-center gap-2 text-sm text-success">
                <CircleCheck className="size-4" /> Atendimento concluído.
              </p>
            )}

            <Separator />

            {!detail ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Carregando…
              </p>
            ) : (
              <>
                {detail.canContact && active && (
                  <div className="grid gap-2">
                    <p className="text-sm font-medium">WhatsApp</p>
                    <div className="grid gap-2">
                      {detail.messages.confirmation && (
                        <Button variant="outline" className="justify-start" onClick={() => openWhatsapp(detail.messages.confirmation)}>
                          <MessageCircle className="size-4" /> Enviar confirmação
                        </Button>
                      )}
                      {detail.messages.reminderDayBefore && (
                        <Button variant="outline" className="justify-start" onClick={() => openWhatsapp(detail.messages.reminderDayBefore)}>
                          <MessageCircle className="size-4" /> Lembrete da véspera
                        </Button>
                      )}
                      {detail.messages.reminderSameDay && (
                        <Button variant="outline" className="justify-start" onClick={() => openWhatsapp(detail.messages.reminderSameDay)}>
                          <MessageCircle className="size-4" /> Lembrete do dia
                        </Button>
                      )}
                    </div>
                  </div>
                )}
                {detail.canContact && a.status === "no_show" && detail.messages.noShow && (
                  <Button variant="outline" className="justify-start" onClick={() => openWhatsapp(detail.messages.noShow)}>
                    <MessageCircle className="size-4" /> Enviar mensagem de falta
                  </Button>
                )}
                <Button
                  variant="ghost"
                  className="justify-start"
                  onClick={async () => {
                    await navigator.clipboard.writeText(detail.manageUrl);
                    toast.success("Link de gerenciamento copiado.");
                  }}
                >
                  <Copy className="size-4" /> Copiar link para o cliente confirmar/reagendar
                </Button>

                <div className="grid gap-2">
                  <p className="text-sm font-medium">Histórico de alterações</p>
                  <ul className="grid gap-2">
                    {detail.events.map((e) => (
                      <li key={e.id} className="text-xs">
                        <span className="font-medium">
                          {eventLabels[e.action] ?? e.action}
                          {e.toStatus && e.action === "status_changed" && `: ${appointmentStatusLabels[e.toStatus as keyof typeof appointmentStatusLabels]}`}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {e.actorName} · {formatRelative(e.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar agendamento?</DialogTitle>
            <DialogDescription>
              {a.clientName} · {formatDateTime(a.startsAt)}. O horário fica livre para outros clientes.
            </DialogDescription>
          </DialogHeader>
          <Field label="Motivo" required>
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: cliente pediu para desmarcar" />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={pending || !reason.trim()}
              onClick={() => {
                setStatus("cancelled", reason);
                setCancelOpen(false);
                setReason("");
              }}
            >
              Cancelar agendamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RescheduleDialog open={rescheduling} onOpenChange={setRescheduling} appointment={a} staff={staff} />
    </>
  );
}

function ActionButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  destructive,
}: {
  icon: typeof Check;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  return (
    <Button variant="outline" className={cn("justify-start", destructive && "text-destructive hover:text-destructive")} onClick={onClick} disabled={disabled}>
      <Icon className="size-4" /> {label}
    </Button>
  );
}

export function RescheduleDialog({
  open,
  onOpenChange,
  appointment,
  staff,
  initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  appointment: AgendaAppointment;
  staff: StaffOption[];
  initial?: { staffMemberId: string; date: string; time: string };
}) {
  const startDate = new Date(appointment.startsAt).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [staffId, setStaffId] = useState(appointment.staffMemberId);
  const [date, setDate] = useState(startDate);
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!open) return;
    setStaffId(initial?.staffMemberId ?? appointment.staffMemberId);
    setDate(initial?.date ?? startDate);
    setTime(initial?.time ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setSlots(null);
    // Os horários livres consideram os serviços (e a duração) do próprio agendamento.
    void api.scheduling.getRescheduleSlots({ appointmentId: appointment.id, date, staffMemberId: staffId }).then(setSlots);
  }, [open, date, staffId, appointment.id]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reagendar</DialogTitle>
          <DialogDescription>
            {appointment.clientName} · {appointment.services.join(" + ")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Profissional">
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger className="w-full">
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
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Horário">
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
          </div>
          {slots === null ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> Conferindo a agenda…
            </p>
          ) : slots.length === 0 ? (
            <p className="text-xs text-muted-foreground">Sem horários livres calculados neste dia. Você ainda pode digitar um horário.</p>
          ) : (
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {slots.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTime(t)}
                  className={cn(
                    "rounded-[8px] border px-2.5 py-1 text-sm tabular-nums hover:border-primary",
                    time === t && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          <Button
            disabled={pending || !time}
            onClick={() =>
              start(async () => {
                const r = await api.scheduling.rescheduleAppointment({ appointmentId: appointment.id, staffMemberId: staffId, date, time });
                if (r.ok) {
                  toast.success(r.message);
                  onOpenChange(false);
                } else toast.error(r.error);
              })
            }
          >
            {pending && <Loader2 className="size-4 animate-spin" />} Reagendar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
