"use client";

import { Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { Button } from "@/web/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { centsToInput, formatCurrency, parseCurrencyToCents } from "@/shared/format";
import type { OrderDetail } from "@/api/modules/orders/queries";
import { PixCard } from "@/web/features/orders/components/pix-card";
import { api } from "@/web/api/browser";

type Line = { methodId: string; amount: string; received: string; installments: string };

export function PaymentDialog({
  open,
  onOpenChange,
  detail,
  isAdmin,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  detail: OrderDetail;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const total = detail.order.totalCents;
  const firstMethod = detail.methods.find((m) => m.kind === "pix") ?? detail.methods[0];
  const [lines, setLines] = useState<Line[]>([]);
  const [pending, start] = useTransition();
  const [negativeStock, setNegativeStock] = useState<string | null>(null);

  useEffect(() => {
    if (open) setLines([{ methodId: firstMethod?.id ?? "", amount: centsToInput(total), received: "", installments: "1" }]);
  }, [open, total, firstMethod?.id]);

  const sum = lines.reduce((n, l) => n + parseCurrencyToCents(l.amount), 0);
  const remaining = total - sum;
  const methodOf = (id: string) => detail.methods.find((m) => m.id === id);

  function submit(allowNegativeStock = false) {
    start(async () => {
      const r = await api.orders.closeOrder({
        orderId: detail.order.id,
        allowNegativeStock,
        payments: lines.map((l) => ({
          paymentMethodId: l.methodId,
          amountCents: parseCurrencyToCents(l.amount),
          receivedCents: methodOf(l.methodId)?.kind === "cash" && l.received ? parseCurrencyToCents(l.received) : null,
          installments: Number(l.installments) || 1,
        })),
      });
      if (r.ok) {
        toast.success(`Comanda #${r.data.number} fechada — ${formatCurrency(r.data.totalCents)} recebidos.`);
        onOpenChange(false);
        router.refresh();
      } else if (r.fieldErrors?.negativeStock && isAdmin) {
        setNegativeStock(r.error);
      } else toast.error(r.error);
    });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Receber pagamento · {formatCurrency(total)}</DialogTitle>
            <DialogDescription>Divida entre formas de pagamento se precisar. A soma tem que fechar o total.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            {lines.map((l, i) => {
              const m = methodOf(l.methodId);
              const amount = parseCurrencyToCents(l.amount);
              const received = parseCurrencyToCents(l.received);
              return (
                <div key={i} className="grid gap-2 rounded-[10px] border p-3">
                  <div className="grid grid-cols-[1fr_130px_auto] gap-2">
                    <Select value={l.methodId} onValueChange={(v) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, methodId: v } : x)))}>
                      <SelectTrigger className="w-full" aria-label="Forma de pagamento">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {detail.methods.map((mm) => (
                          <SelectItem key={mm.id} value={mm.id}>
                            {mm.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <MoneyInput value={l.amount} onChange={(v) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, amount: v } : x)))} aria-label="Valor" />
                    <Button type="button" variant="ghost" size="icon" disabled={lines.length === 1} aria-label="Remover forma" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                  {m?.kind === "cash" && (
                    <div className="grid grid-cols-2 items-center gap-2 text-sm">
                      <MoneyInput placeholder="Valor recebido" value={l.received} onChange={(v) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, received: v } : x)))} aria-label="Valor recebido em dinheiro" />
                      <span className="tabular-nums">{received > amount ? `Troco: ${formatCurrency(received - amount)}` : "Sem troco"}</span>
                    </div>
                  )}
                  {m?.kind === "credit_installments" && (
                    <Select value={l.installments} onValueChange={(v) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, installments: v } : x)))}>
                      <SelectTrigger className="w-40" aria-label="Parcelas">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 11 }, (_, k) => k + 2).map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n}x
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {m?.kind === "pix" && amount > 0 && detail.pix && (
                    <PixCard pix={detail.pix} amountCents={amount} txid={`COMANDA${detail.order.number}`} />
                  )}
                  {m?.kind === "pix" && !detail.pix && (
                    <p className="text-xs text-muted-foreground">Cadastre a chave Pix na configuração de pagamentos para gerar o QR Code.</p>
                  )}
                </div>
              );
            })}
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              onClick={() =>
                setLines((ls) => [
                  ...ls,
                  { methodId: detail.methods.find((m) => m.kind === "cash")?.id ?? detail.methods[0]?.id ?? "", amount: remaining > 0 ? centsToInput(remaining) : "", received: "", installments: "1" },
                ])
              }
            >
              <Plus className="size-4" /> Dividir pagamento
            </Button>
            <p className={`text-sm font-medium tabular-nums ${remaining === 0 ? "text-success" : "text-destructive"}`}>
              {remaining === 0 ? "Total conferido." : remaining > 0 ? `Faltam ${formatCurrency(remaining)}` : `Passou ${formatCurrency(-remaining)} do total`}
            </p>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Voltar
            </Button>
            <Button disabled={pending || remaining !== 0} onClick={() => submit()}>
              {pending && <Loader2 className="size-4 animate-spin" />} Fechar comanda
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!negativeStock}
        onOpenChange={(o) => !o && setNegativeStock(null)}
        title="Estoque insuficiente"
        description={negativeStock}
        confirmLabel="Vender mesmo assim"
        onConfirm={() => submit(true)}
      />
    </>
  );
}
