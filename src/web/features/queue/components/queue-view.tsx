"use client";

import { ArrowDown, ArrowUp, ListOrdered, Megaphone, MonitorPlay, Receipt, UserMinus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/web/components/common/empty-state";
import { Field } from "@/web/components/common/field";
import { PageHeader } from "@/web/components/common/page-header";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { formatRelative } from "@/shared/format";
import { ClientPicker, type PickedClient } from "@/web/features/clients/components/client-picker";
import type { QueueEntry } from "@/api/modules/queue/server";
import { api } from "@/web/api/browser";

type Staff = { id: string; fullName: string; nickname: string | null };

export function QueueView({
  entries,
  staff,
  services,
  canManage,
  ownStaffId,
  enabled,
}: {
  entries: QueueEntry[];
  staff: Staff[];
  services: { id: string; name: string }[];
  canManage: boolean;
  ownStaffId: string | null;
  enabled: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [adding, setAdding] = useState(params.get("novo") === "1");
  const [calling, setCalling] = useState<QueueEntry | null>(null);
  const [pending, start] = useTransition();
  const name = (id: string | null) => staff.find((s) => s.id === id)?.nickname || staff.find((s) => s.id === id)?.fullName.split(" ")[0];

  useEffect(() => {
    const t = setInterval(() => router.refresh(), 30_000);
    return () => clearInterval(t);
  }, [router]);

  function run(p: Promise<{ ok: boolean; message?: string; error?: string }>) {
    start(async () => {
      const r = await p;
      if (r.ok) {
        if (r.message) toast.success(r.message);
      } else toast.error(r.error);
    });
  }

  return (
    <>
      <PageHeader
        title="Fila de chegada"
        description="Quem chegou sem horário marcado, na ordem de chegada, com tempo de espera estimado."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/app/fila/painel" target="_blank">
                <MonitorPlay className="size-4" /> Modo TV
              </Link>
            </Button>
            {canManage && (
              <Button onClick={() => setAdding(true)}>
                <UserPlus className="size-4" /> Adicionar à fila
              </Button>
            )}
          </>
        }
      />
      {!enabled && (
        <p className="mb-4 rounded-[10px] bg-warning-soft p-3 text-sm text-warning">
          A barbearia está configurada como “somente agendamento”. A fila continua funcionando, mas não aparece na página pública.
        </p>
      )}
      {entries.length === 0 ? (
        <EmptyState
          icon={ListOrdered}
          title="Ninguém esperando"
          description="Quando alguém chegar sem horário, adicione aqui para organizar a ordem de atendimento."
          action={
            canManage && (
              <Button onClick={() => setAdding(true)}>
                <UserPlus className="size-4" /> Adicionar à fila
              </Button>
            )
          }
        />
      ) : (
        <Card className="divide-y p-0">
          {entries.map((e, i) => (
            <div key={e.id} className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{e.displayName}</p>
                <p className="text-sm text-muted-foreground">
                  {e.serviceNames.join(" + ") || "Serviço a definir"}
                  {e.preferredStaffId && ` · prefere ${name(e.preferredStaffId)}`} · chegou {formatRelative(e.arrivedAt)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold tabular-nums">{e.estimatedWaitMin === 0 ? "Pode chamar agora" : `~${e.estimatedWaitMin} min`}</p>
                {e.estimatedStaffId && <p className="text-xs text-muted-foreground">com {name(e.estimatedStaffId)}</p>}
              </div>
              <div className="flex gap-1">
                {canManage && (
                  <>
                    <Button variant="ghost" size="icon-sm" disabled={i === 0 || pending} aria-label="Subir" onClick={() => run(api.queue.moveInQueue(e.id, "up"))}>
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" disabled={i === entries.length - 1 || pending} aria-label="Descer" onClick={() => run(api.queue.moveInQueue(e.id, "down"))}>
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Remover (desistiu)" disabled={pending} onClick={() => run(api.queue.removeFromQueue(e.id, "Desistiu"))}>
                      <UserMinus className="size-4" />
                    </Button>
                  </>
                )}
                {(canManage || ownStaffId) && (
                  <Button size="sm" onClick={() => setCalling(e)}>
                    <Megaphone className="size-4" /> Chamar
                  </Button>
                )}
              </div>
            </div>
          ))}
        </Card>
      )}

      {canManage && <AddDialog open={adding} onOpenChange={setAdding} staff={staff} services={services} />}
      <CallDialog
        entry={calling}
        staff={canManage ? staff : staff.filter((s) => s.id === ownStaffId)}
        onClose={() => setCalling(null)}
        onCalled={(appointmentId) => {
          setCalling(null);
          toast.success("Atendimento iniciado.", {
            action: { label: "Abrir comanda", onClick: () => router.push(`/app/comandas?agendamento=${appointmentId}`) },
          });
        }}
      />
    </>
  );
}

function AddDialog({ open, onOpenChange, staff, services }: { open: boolean; onOpenChange: (o: boolean) => void; staff: Staff[]; services: { id: string; name: string }[] }) {
  const [client, setClient] = useState<PickedClient | null>(null);
  const [name, setName] = useState("");
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [preferred, setPreferred] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar à fila</DialogTitle>
          <DialogDescription>Busque o cliente ou apenas digite o primeiro nome.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <ClientPicker value={client} onChange={setClient} />
          {!client && (
            <Field label="Ou só o nome">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Pedro" />
            </Field>
          )}
          <div className="grid max-h-40 gap-1 overflow-y-auto rounded-[10px] border p-2">
            {services.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={serviceIds.includes(s.id)} onCheckedChange={(v) => setServiceIds((ids) => (v ? [...ids, s.id] : ids.filter((x) => x !== s.id)))} />
                {s.name}
              </label>
            ))}
          </div>
          <Field label="Barbeiro preferido">
            <Select value={preferred || "__any"} onValueChange={(v) => setPreferred(v === "__any" ? "" : v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__any">Qualquer barbeiro</SelectItem>
                {staff.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.nickname || s.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await api.queue.addToQueue({ clientId: client?.id ?? null, displayName: client ? client.fullName : name, serviceIds, preferredStaffId: preferred || null });
                if (r.ok) {
                  toast.success(r.message);
                  setClient(null);
                  setName("");
                  setServiceIds([]);
                  setPreferred("");
                  onOpenChange(false);
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            Adicionar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CallDialog({ entry, staff, onClose, onCalled }: { entry: QueueEntry | null; staff: Staff[]; onClose: () => void; onCalled: (id: string) => void }) {
  const [staffId, setStaffId] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => {
    if (entry) setStaffId(entry.preferredStaffId ?? entry.estimatedStaffId ?? staff[0]?.id ?? "");
  }, [entry, staff]);
  return (
    <Dialog open={!!entry} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Chamar {entry?.displayName}</DialogTitle>
          <DialogDescription>O atendimento começa agora na agenda do barbeiro escolhido.</DialogDescription>
        </DialogHeader>
        <Select value={staffId} onValueChange={setStaffId}>
          <SelectTrigger className="w-full" aria-label="Barbeiro">
            <SelectValue placeholder="Barbeiro" />
          </SelectTrigger>
          <SelectContent>
            {staff.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.nickname || s.fullName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={!staffId || pending}
            onClick={() =>
              start(async () => {
                if (!entry) return;
                const r = await api.queue.callFromQueue(entry.id, staffId);
                if (r.ok) onCalled(r.data.appointmentId);
                else toast.error(r.error);
              })
            }
          >
            <Receipt className="size-4" /> Iniciar atendimento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
