"use client";

import { CalendarCheck, CalendarClock, CircleX, Loader2, MessageCircle, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { Textarea } from "@/web/components/ui/textarea";
import { cn } from "@/web/lib/utils";
import { whatsappLink } from "@/shared/whatsapp";
import { api } from "@/web/api/browser";

export type ManageData = {
  token: string;
  reviewToken: string | null;
  organizationName: string;
  organizationWhatsapp: string | null;
  address: string;
  clientFirstName: string;
  staffName: string;
  services: string[];
  date: string;
  time: string;
  endTime: string;
  status: string;
  canChange: boolean;
  deadlineHours: number;
  reviewed: boolean;
};

const statusText: Record<string, { label: string; tone: "neutral" | "info" | "success" | "danger" | "gold" | "violet" }> = {
  scheduled: { label: "Agendado", tone: "neutral" },
  confirmed: { label: "Presença confirmada", tone: "info" },
  arrived: { label: "Você chegou", tone: "violet" },
  in_progress: { label: "Em atendimento", tone: "gold" },
  completed: { label: "Atendimento concluído", tone: "success" },
  no_show: { label: "Falta registrada", tone: "danger" },
  cancelled: { label: "Cancelado", tone: "neutral" },
};

export function ManageAppointment({ data }: { data: ManageData }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"view" | "reschedule" | "cancel">("view");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(data.date);
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<string[] | null>(null);
  const active = data.status === "scheduled" || data.status === "confirmed";

  useEffect(() => {
    if (mode !== "reschedule") return;
    setSlots(null);
    setTime("");
    void api.booking.getManageSlots(data.token, date).then(setSlots);
  }, [mode, date, data.token]);

  function run(fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) {
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(r.message);
        setMode("view");
        router.refresh();
      } else toast.error(r.error);
    });
  }

  const s = statusText[data.status];
  return (
    <div className="grid gap-5">
      <div>
        <p className="text-sm text-muted-foreground">Olá, {data.clientFirstName}!</p>
        <h1 className="font-display text-3xl">{data.organizationName}</h1>
      </div>
      <div className="grid gap-2 rounded-[14px] border bg-card p-4">
        <StatusBadge tone={s?.tone} className="w-fit">
          {s?.label}
        </StatusBadge>
        <p className="text-lg font-semibold">{data.services.join(" + ")}</p>
        <p className="text-muted-foreground">
          {data.date.split("-").reverse().join("/")} das {data.time} às {data.endTime} · com {data.staffName}
        </p>
        {data.address && <p className="text-sm text-muted-foreground">{data.address}</p>}
      </div>

      {active && mode === "view" && (
        <div className="grid gap-2">
          {data.status === "scheduled" && (
            <Button size="lg" disabled={pending} onClick={() => run(() => api.booking.confirmByClient(data.token))}>
              <CalendarCheck className="size-4" /> Confirmar presença
            </Button>
          )}
          {data.canChange ? (
            <>
              <Button size="lg" variant="outline" onClick={() => setMode("reschedule")}>
                <CalendarClock className="size-4" /> Reagendar
              </Button>
              <Button size="lg" variant="ghost" className="text-destructive" onClick={() => setMode("cancel")}>
                <CircleX className="size-4" /> Cancelar
              </Button>
            </>
          ) : (
            <p className="rounded-[10px] bg-warning-soft p-3 text-sm text-warning">
              O prazo para cancelar ou reagendar online terminou ({data.deadlineHours}h antes). Fale com a barbearia.
            </p>
          )}
        </div>
      )}

      {mode === "reschedule" && (
        <div className="grid gap-3 rounded-[14px] border bg-card p-4">
          <p className="font-medium">Escolha um novo horário com {data.staffName}</p>
          <Input type="date" value={date} min={new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })} onChange={(e) => setDate(e.target.value)} />
          {slots === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Buscando horários…
            </p>
          ) : slots.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum horário livre neste dia. Tente outra data.</p>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {slots.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTime(t)}
                  className={cn("rounded-[10px] border py-2 text-sm tabular-nums", time === t && "border-primary bg-primary text-primary-foreground")}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setMode("view")}>
              Voltar
            </Button>
            <Button className="flex-1" disabled={!time || pending} onClick={() => run(() => api.booking.rescheduleByClient(data.token, date, time))}>
              Confirmar novo horário
            </Button>
          </div>
        </div>
      )}

      {mode === "cancel" && (
        <div className="grid gap-3 rounded-[14px] border bg-card p-4">
          <p className="font-medium">Cancelar este horário?</p>
          <Textarea rows={2} placeholder="Motivo (opcional)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setMode("view")}>
              Voltar
            </Button>
            <Button variant="destructive" className="flex-1" disabled={pending} onClick={() => run(() => api.booking.cancelByClient(data.token, reason))}>
              Cancelar agendamento
            </Button>
          </div>
        </div>
      )}

      {data.status === "completed" && data.reviewToken && !data.reviewed && (
        <Button asChild size="lg">
          <Link href={`/avaliar/${data.reviewToken}`}>
            <Star className="size-4" /> Avaliar atendimento
          </Link>
        </Button>
      )}

      {data.organizationWhatsapp && (
        <Button asChild variant="outline">
          <a href={whatsappLink(data.organizationWhatsapp, "Olá! Tenho uma dúvida sobre meu agendamento.")} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="size-4" /> Falar com a barbearia
          </a>
        </Button>
      )}
    </div>
  );
}
