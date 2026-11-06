"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { Button } from "@/web/components/ui/button";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/web/components/ui/sheet";
import { Switch } from "@/web/components/ui/switch";
import { Textarea } from "@/web/components/ui/textarea";
import { centsToInput } from "@/shared/format";
import { weekdayShortLabels } from "@/shared/i18n/pt-BR";
import { cn } from "@/web/lib/utils";
import type { ClubData } from "@/api/modules/club/queries";
import { api } from "@/web/api/browser";

type Plan = ClubData["plans"][number];

export function PlanFormSheet({
  open,
  onOpenChange,
  plan,
  services,
  barbers,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  plan: Plan | null;
  services: ClubData["services"];
  barbers: ClubData["barbers"];
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [minDays, setMinDays] = useState("0");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [items, setItems] = useState<Record<string, { enabled: boolean; quantity: string }>>({});
  const [staffIds, setStaffIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [showPublic, setShowPublic] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!open) return;
    setName(plan?.name ?? "");
    setDescription(plan?.description ?? "");
    setPrice(plan ? centsToInput(plan.priceCents) : "");
    setMinDays(String(plan?.minDaysBetweenUses ?? 7));
    setWeekdays(plan?.allowedWeekdays ?? []);
    setItems(
      Object.fromEntries(
        services.map((s) => {
          const inc = plan?.services.find((x) => x.serviceId === s.id);
          return [s.id, { enabled: !!inc, quantity: inc?.quantity ? String(inc.quantity) : "" }];
        }),
      ),
    );
    setStaffIds(plan?.staffIds ?? []);
    setIsActive(plan?.isActive ?? true);
    setShowPublic(plan?.showPublic ?? true);
    setErrors({});
  }, [open, plan, services]);

  function submit() {
    start(async () => {
      const r = await api.club.savePlan({
        id: plan?.id,
        name,
        description,
        price,
        minDaysBetweenUses: Number(minDays) || 0,
        allowedWeekdays: weekdays,
        services: services.map((s) => ({ serviceId: s.id, enabled: items[s.id]?.enabled ?? false, quantity: items[s.id]?.quantity ?? "" })),
        staffIds,
        isActive,
        showPublic,
      });
      if (r.ok) {
        toast.success(r.message);
        onOpenChange(false);
      } else {
        setErrors(r.fieldErrors ?? {});
        toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>{plan ? "Editar plano" : "Novo plano do clube"}</SheetTitle>
          <SheetDescription>Mensalidade fixa com serviços incluídos.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 p-4">
          <Field label="Nome do plano" error={errors.name} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Clube Corte" />
          </Field>
          <Field label="Descrição" hint="Aparece na página de agendamento.">
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Preço mensal" error={errors.price} required>
              <MoneyInput value={price} onChange={setPrice} />
            </Field>
            <Field label="Mínimo de dias entre usos" hint="0 = sem limite.">
              <Input type="number" min={0} value={minDays} onChange={(e) => setMinDays(e.target.value)} />
            </Field>
          </div>
          <div className="grid gap-2">
            <p className="text-sm font-medium">Serviços incluídos</p>
            <div className="divide-y rounded-[10px] border">
              {services.map((s) => (
                <div key={s.id} className="flex items-center gap-3 px-3 py-2">
                  <Checkbox
                    checked={items[s.id]?.enabled ?? false}
                    onCheckedChange={(v) => setItems((x) => ({ ...x, [s.id]: { ...x[s.id], enabled: v === true } }))}
                    aria-label={`Incluir ${s.name}`}
                  />
                  <span className="flex-1 text-sm">{s.name}</span>
                  {items[s.id]?.enabled && (
                    <Input
                      type="number"
                      min={1}
                      placeholder="Ilimitado"
                      className="h-8 w-28 text-right"
                      value={items[s.id]?.quantity ?? ""}
                      onChange={(e) => setItems((x) => ({ ...x, [s.id]: { ...x[s.id], quantity: e.target.value } }))}
                      aria-label={`Quantidade por mês de ${s.name}`}
                    />
                  )}
                </div>
              ))}
            </div>
            {errors.services && <p className="text-xs text-destructive">{errors.services}</p>}
            <p className="text-xs text-muted-foreground">Deixe a quantidade vazia para uso ilimitado no mês.</p>
          </div>
          <div className="grid gap-2">
            <p className="text-sm font-medium">Dias permitidos (opcional)</p>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))}
                  className={cn("rounded-full border px-3 py-1 text-sm", weekdays.includes(d) && "border-primary bg-primary-soft font-medium")}
                >
                  {weekdayShortLabels[d]}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Nenhum marcado = vale todos os dias. Útil para planos mais baratos de terça a quinta.</p>
          </div>
          {barbers.length > 1 && (
            <div className="grid gap-2">
              <p className="text-sm font-medium">Barbeiros participantes</p>
              <div className="flex flex-wrap gap-1.5">
                {barbers.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setStaffIds((s) => (s.includes(b.id) ? s.filter((x) => x !== b.id) : [...s, b.id]))}
                    className={cn("rounded-full border px-3 py-1 text-sm", staffIds.includes(b.id) && "border-primary bg-primary-soft font-medium")}
                  >
                    {b.fullName}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Nenhum marcado = todos os barbeiros.</p>
            </div>
          )}
          <label className="flex items-center justify-between gap-4 rounded-[10px] border p-3 text-sm">
            Plano ativo
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </label>
          <label className="flex items-center justify-between gap-4 rounded-[10px] border p-3 text-sm">
            Mostrar na página de agendamento
            <Switch checked={showPublic} onCheckedChange={setShowPublic} />
          </label>
        </div>
        <SheetFooter className="sticky bottom-0 flex-row justify-end border-t bg-background">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={pending}>
            {plan ? "Salvar plano" : "Criar plano"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
