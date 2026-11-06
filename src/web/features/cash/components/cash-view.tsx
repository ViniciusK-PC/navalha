"use client";

import { ArrowDownCircle, ArrowUpCircle, Loader2, Lock, Unlock, Wallet } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { EmptyState } from "@/web/components/common/empty-state";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { PageHeader } from "@/web/components/common/page-header";
import { PrintButton } from "@/web/components/common/print-button";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Input } from "@/web/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { Textarea } from "@/web/components/ui/textarea";
import { formatCurrency, formatDateTime, formatTime, parseCurrencyToCents } from "@/shared/format";
import { api } from "@/web/api/browser";

type Summary = {
  openedAt: Date;
  openedByName: string | null;
  openingAmountCents: number;
  byMethod: { methodId: string; label: string; kind: string; amountCents: number; count: number }[];
  movements: { id: string; type: "withdrawal" | "deposit"; amountCents: number; reason: string; createdAt: Date }[];
  expectedCash: number;
  tipsCents: number;
  ordersCount: number;
  totalCents: number;
  stale: boolean;
};

type HistoryRow = {
  id: string;
  openedAt: Date;
  closedAt: Date | null;
  openingAmountCents: number;
  differenceCents: number | null;
  notes: string | null;
  closedByName: string | null;
};

export function CashView({ current, history }: { current: Summary | null; history: HistoryRow[] }) {
  const [opening, setOpening] = useState("");
  const [pending, start] = useTransition();
  const [movement, setMovement] = useState<"withdrawal" | "deposit" | null>(null);
  const [closing, setClosing] = useState(false);

  return (
    <>
      <PageHeader
        title="Caixa"
        description="Abertura, sangrias, suprimentos e fechamento com conferência."
        actions={
          current && (
            <>
              <Button variant="outline" onClick={() => setMovement("withdrawal")}>
                <ArrowUpCircle className="size-4" /> Sangria
              </Button>
              <Button variant="outline" onClick={() => setMovement("deposit")}>
                <ArrowDownCircle className="size-4" /> Suprimento
              </Button>
              <Button onClick={() => setClosing(true)}>
                <Lock className="size-4" /> Fechar caixa
              </Button>
            </>
          )
        }
      />

      {!current ? (
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Unlock className="size-4" /> Abrir caixa
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-sm text-muted-foreground">Informe quanto dinheiro há na gaveta para troco.</p>
            <Field label="Troco inicial">
              <MoneyInput value={opening} onChange={setOpening} />
            </Field>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await api.cash.openCash(parseCurrencyToCents(opening || "0"));
                  if (r.ok) toast.success(r.message);
                  else toast.error(r.error);
                })
              }
            >
              {pending && <Loader2 className="size-4 animate-spin" />} Abrir caixa
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {current.stale && (
            <p className="rounded-[10px] bg-warning-soft p-3 text-sm text-warning">
              Este caixa foi aberto em outro dia ({formatDateTime(current.openedAt)}). Feche-o e abra um novo para manter a conferência diária.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Aberto às" value={`${formatTime(current.openedAt)}${current.openedByName ? ` · ${current.openedByName.split(" ")[0]}` : ""}`} />
            <Stat label="Recebido" value={formatCurrency(current.totalCents)} />
            <Stat label="Comandas" value={String(current.ordersCount)} />
            <Stat label="Dinheiro esperado na gaveta" value={formatCurrency(current.expectedCash)} highlight />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Por forma de pagamento</CardTitle>
              </CardHeader>
              <CardContent>
                {current.byMethod.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum recebimento ainda.</p>
                ) : (
                  <ul className="grid gap-2 text-sm">
                    {current.byMethod.map((m) => (
                      <li key={m.methodId} className="flex justify-between tabular-nums">
                        <span>
                          {m.label} <span className="text-muted-foreground">({m.count})</span>
                        </span>
                        <span className="font-medium">{formatCurrency(m.amountCents)}</span>
                      </li>
                    ))}
                    {current.tipsCents > 0 && (
                      <li className="flex justify-between border-t pt-2 text-muted-foreground tabular-nums">
                        <span>Inclui gorjetas</span>
                        <span>{formatCurrency(current.tipsCents)}</span>
                      </li>
                    )}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Movimentações da gaveta</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-2 text-sm">
                  <li className="flex justify-between tabular-nums">
                    <span>Troco inicial</span>
                    <span>{formatCurrency(current.openingAmountCents)}</span>
                  </li>
                  {current.movements.map((m) => (
                    <li key={m.id} className="flex justify-between gap-2 tabular-nums">
                      <span>
                        {m.type === "withdrawal" ? "Sangria" : "Suprimento"} · {m.reason}{" "}
                        <span className="text-muted-foreground">{formatTime(m.createdAt)}</span>
                      </span>
                      <span className={m.type === "withdrawal" ? "text-destructive" : "text-success"}>
                        {m.type === "withdrawal" ? "-" : "+"}
                        {formatCurrency(m.amountCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">Histórico</h2>
        {history.length === 0 ? (
          <EmptyState icon={Wallet} title="Nenhum caixa fechado ainda" />
        ) : (
          <Card className="overflow-hidden p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Abertura</TableHead>
                  <TableHead>Fechamento</TableHead>
                  <TableHead className="hidden sm:table-cell">Fechado por</TableHead>
                  <TableHead className="text-right">Diferença</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell>{formatDateTime(h.openedAt)}</TableCell>
                    <TableCell>{h.closedAt ? formatDateTime(h.closedAt) : "—"}</TableCell>
                    <TableCell className="hidden sm:table-cell">{h.closedByName ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      {!h.differenceCents ? (
                        <StatusBadge tone="success">Conferido</StatusBadge>
                      ) : (
                        <StatusBadge tone={h.differenceCents > 0 ? "warning" : "danger"}>
                          {h.differenceCents > 0 ? "Sobra" : "Falta"} {formatCurrency(Math.abs(h.differenceCents))}
                        </StatusBadge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </section>

      <MovementDialog type={movement} onClose={() => setMovement(null)} />
      {current && <CloseDialog open={closing} onOpenChange={setClosing} current={current} />}
    </>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <Card className={highlight ? "border-primary" : undefined}>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function MovementDialog({ type, onClose }: { type: "withdrawal" | "deposit" | null; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={!!type} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{type === "withdrawal" ? "Sangria (retirar dinheiro)" : "Suprimento (colocar dinheiro)"}</DialogTitle>
          <DialogDescription>Fica registrado no fechamento do caixa.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="Valor">
            <MoneyInput value={amount} onChange={setAmount} />
          </Field>
          <Field label="Motivo">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={type === "withdrawal" ? "Ex.: depósito no banco" : "Ex.: reforço de troco"} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                if (!type) return;
                const r = await api.cash.addCashMovement({ type, amountCents: parseCurrencyToCents(amount), reason });
                if (r.ok) {
                  toast.success(r.message);
                  setAmount("");
                  setReason("");
                  onClose();
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CloseDialog({ open, onOpenChange, current }: { open: boolean; onOpenChange: (o: boolean) => void; current: Summary }) {
  const others = current.byMethod.filter((m) => m.kind !== "cash");
  const [cash, setCash] = useState("");
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [confirmDiff, setConfirmDiff] = useState(false);

  const countedCash = parseCurrencyToCents(cash);
  let diff = cash ? countedCash - current.expectedCash : 0;
  for (const m of others) if (counts[m.methodId]) diff += parseCurrencyToCents(counts[m.methodId]) - m.amountCents;

  async function submit() {
    const counted: Record<string, number> = { cash: countedCash };
    for (const m of others) if (counts[m.methodId]) counted[m.methodId] = parseCurrencyToCents(counts[m.methodId]);
    const r = await api.cash.closeCash({ counted, notes });
    if (r.ok) {
      toast.success(r.data.differenceCents === 0 ? "Caixa fechado e conferido." : `Caixa fechado com ${r.data.differenceCents > 0 ? "sobra" : "falta"} de ${formatCurrency(Math.abs(r.data.differenceCents))}.`);
      onOpenChange(false);
    } else toast.error(r.error);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Fechar caixa</DialogTitle>
            <DialogDescription>Conte o dinheiro da gaveta e confira os outros meios pelo extrato da maquininha.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Field label={`Dinheiro contado (esperado ${formatCurrency(current.expectedCash)})`} required>
              <MoneyInput value={cash} onChange={setCash} />
            </Field>
            {others.map((m) => (
              <Field key={m.methodId} label={`${m.label} (sistema: ${formatCurrency(m.amountCents)})`}>
                <MoneyInput value={counts[m.methodId] ?? ""} onChange={(v) => setCounts((c) => ({ ...c, [m.methodId]: v }))} placeholder="Opcional" />
              </Field>
            ))}
            <Field label="Observações">
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            {cash && (
              <p className={`text-sm font-medium tabular-nums ${diff === 0 ? "text-success" : "text-destructive"}`}>
                {diff === 0 ? "Tudo confere." : `${diff > 0 ? "Sobra" : "Falta"} de ${formatCurrency(Math.abs(diff))}`}
              </p>
            )}
            <div className="print:hidden">
              <PrintButton label="Imprimir resumo" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button disabled={!cash} onClick={() => (diff !== 0 ? setConfirmDiff(true) : void submit())}>
              Fechar caixa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmDiff}
        onOpenChange={setConfirmDiff}
        title={`Fechar o caixa com diferença de ${formatCurrency(Math.abs(diff))} (${diff > 0 ? "sobra" : "falta"})?`}
        description="A diferença fica registrada no histórico e a administração é avisada."
        confirmLabel="Fechar mesmo assim"
        destructive={diff < 0}
        onConfirm={submit}
      />
    </>
  );
}
