"use client";

import { MessageCircle, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { Button } from "@/web/components/ui/button";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Separator } from "@/web/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/web/components/ui/sheet";
import { whatsappLink } from "@/shared/whatsapp";
import { ClientPicker, type PickedClient } from "@/web/features/clients/components/client-picker";
import { periodLabels } from "@/shared/schemas/scheduling";
import type { ServiceOption, StaffOption } from "@/web/features/scheduling/components/new-appointment-sheet";
import { api } from "@/web/api/browser";

export type WaitlistEntry = {
  id: string;
  date: string;
  period: keyof typeof periodLabels;
  clientId: string;
  clientName: string;
  clientPhone: string | null;
  notes: string | null;
  serviceIds: string[];
};

export function WaitlistSheet({
  open,
  onOpenChange,
  entries,
  date,
  services,
  staff,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  entries: WaitlistEntry[];
  date: string;
  services: ServiceOption[];
  staff: StaffOption[];
}) {
  const [client, setClient] = useState<PickedClient | null>(null);
  const [period, setPeriod] = useState<keyof typeof periodLabels>("any");
  const [entryDate, setEntryDate] = useState(date);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [preferred, setPreferred] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();
  const svcNames = new Map(services.map((s) => [s.id, s.name]));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>Lista de espera</SheetTitle>
          <SheetDescription>Quando um horário liberar, você recebe um aviso para chamar quem está esperando.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 p-4">
          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Ninguém na lista de espera para estes dias.</p>
          ) : (
            <ul className="grid gap-2">
              {entries.map((e) => (
                <li key={e.id} className="flex items-start gap-2 rounded-[10px] border p-3">
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{e.clientName}</p>
                    <p className="text-muted-foreground">
                      {e.date.split("-").reverse().join("/")} · {periodLabels[e.period]}
                      {e.serviceIds.length > 0 && ` · ${e.serviceIds.map((id) => svcNames.get(id)).filter(Boolean).join(" + ")}`}
                    </p>
                    {e.notes && <p className="text-xs text-muted-foreground">{e.notes}</p>}
                  </div>
                  {e.clientPhone && (
                    <Button asChild variant="ghost" size="icon-sm" aria-label="Avisar no WhatsApp">
                      <a
                        href={whatsappLink(e.clientPhone, `Oi, ${e.clientName.split(" ")[0]}! Liberou um horário aqui na barbearia. Quer que eu reserve para você?`)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle className="size-4" />
                      </a>
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remover da lista"
                    onClick={() =>
                      start(async () => {
                        const r = await api.scheduling.removeFromWaitlist(e.id);
                        if (r.ok) toast.success(r.message);
                        else toast.error(r.error);
                      })
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <Separator />
          <p className="text-sm font-medium">Adicionar à lista</p>
          <ClientPicker value={client} onChange={setClient} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data">
              <Input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
            </Field>
            <Field label="Período">
              <Select value={period} onValueChange={(v) => setPeriod(v as keyof typeof periodLabels)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(periodLabels).map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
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
          <div className="grid max-h-40 gap-1 overflow-y-auto rounded-[10px] border p-2">
            {services.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={serviceIds.includes(s.id)}
                  onCheckedChange={(v) => setServiceIds((ids) => (v ? [...ids, s.id] : ids.filter((x) => x !== s.id)))}
                />
                {s.name}
              </label>
            ))}
          </div>
          <Field label="Observação">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Button
            disabled={!client || pending}
            onClick={() =>
              start(async () => {
                if (!client) return;
                const r = await api.scheduling.addToWaitlist({ clientId: client.id, date: entryDate, period, serviceIds, preferredStaffId: preferred, notes });
                if (r.ok) {
                  toast.success(r.message);
                  setClient(null);
                  setServiceIds([]);
                  setNotes("");
                } else toast.error(r.error);
              })
            }
          >
            Adicionar à lista de espera
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
