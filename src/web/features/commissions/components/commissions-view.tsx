"use client";

import { Banknote, FileText, Loader2, MessageCircle, Percent, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/web/components/common/empty-state";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { PageHeader } from "@/web/components/common/page-header";
import { PrintButton } from "@/web/components/common/print-button";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { formatCurrency, formatDate, formatDateTime } from "@/shared/format";
import { whatsappLink } from "@/shared/whatsapp";
import type { CommissionRow, CommissionStatement } from "@/api/modules/commissions/queries";
import { api } from "@/web/api/browser";

const typeLabels = { service: "Serviço", product: "Produto", subscription: "Assinante", tip: "Gorjeta" } as const;
const d = (iso: string) => iso.split("-").reverse().join("/");

export function CommissionsView({
  rows,
  period,
  isAdmin,
  ownStaffId,
  periodPicker,
  staffPhones,
}: {
  rows: CommissionRow[];
  period: { from: string; to: string };
  isAdmin: boolean;
  ownStaffId: string | null;
  periodPicker: React.ReactNode;
  staffPhones: Record<string, string | null>;
}) {
  const [statementFor, setStatementFor] = useState<CommissionRow | null>(!isAdmin ? (rows[0] ?? null) : null);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [paying, setPaying] = useState<CommissionRow | null>(null);
  const totals = rows.reduce(
    (t, r) => ({ revenue: t.revenue + r.revenueCents, pending: t.pending + r.pendingCents, adv: t.adv + r.advancesCents, pay: t.pay + r.toPayCents }),
    { revenue: 0, pending: 0, adv: 0, pay: 0 },
  );

  if (!isAdmin) {
    const me = rows.find((r) => r.staffId === ownStaffId);
    return (
      <>
        <PageHeader title="Minhas comissões" description="O que você gerou e tem a receber no período." />
        {periodPicker}
        {!me ? (
          <EmptyState icon={Percent} title="Sem comissões" description="Seu cadastro de barbeiro não foi encontrado." />
        ) : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Atendimentos" value={String(me.services)} />
              <Stat label="Comissão no período" value={formatCurrency(me.pendingCents + me.paidCents)} />
              <Stat label="Vales em aberto" value={formatCurrency(me.advancesCents)} />
              <Stat label="A receber" value={formatCurrency(me.toPayCents)} highlight />
            </div>
            <Statement row={me} period={period} isAdmin={false} />
          </>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Comissões"
        description="Calculadas automaticamente a cada comanda fechada. Feche o período e pague com os vales descontados."
        actions={
          <Button variant="outline" onClick={() => setAdvanceOpen(true)}>
            <Banknote className="size-4" /> Registrar vale
          </Button>
        }
      />
      {periodPicker}
      {rows.length === 0 ? (
        <EmptyState icon={Percent} title="Nenhum barbeiro cadastrado" />
      ) : (
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Barbeiro</TableHead>
                <TableHead className="text-right">Atendimentos</TableHead>
                <TableHead className="hidden text-right md:table-cell">Faturamento gerado</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Serviços</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Produtos</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Assinantes</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Gorjetas</TableHead>
                <TableHead className="text-right">Vales</TableHead>
                <TableHead className="text-right">A pagar</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.staffId}>
                  <TableCell className="font-medium">
                    {r.name} {!r.isActive && <StatusBadge>Inativo</StatusBadge>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r.services}</TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">{formatCurrency(r.revenueCents)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatCurrency(r.serviceCents)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatCurrency(r.productCents)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatCurrency(r.subscriptionCents)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatCurrency(r.tipCents)}</TableCell>
                  <TableCell className="text-right tabular-nums text-destructive">{r.advancesCents ? `-${formatCurrency(r.advancesCents)}` : "—"}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(r.toPayCents)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setStatementFor(r)}>
                        <FileText className="size-4" /> Extrato
                      </Button>
                      <Button size="sm" variant="outline" disabled={r.pendingCents === 0 && r.advancesCents === 0} onClick={() => setPaying(r)}>
                        Pagar
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2}>Total</TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{formatCurrency(totals.revenue)}</TableCell>
                <TableCell className="hidden lg:table-cell" colSpan={4} />
                <TableCell className="text-right tabular-nums">{totals.adv ? `-${formatCurrency(totals.adv)}` : "—"}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(totals.pay)}</TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          </Table>
        </Card>
      )}

      <Dialog open={!!statementFor} onOpenChange={(o) => !o && setStatementFor(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Extrato de {statementFor?.name}</DialogTitle>
            <DialogDescription>
              {d(period.from)} a {d(period.to)}
            </DialogDescription>
          </DialogHeader>
          {statementFor && <Statement row={statementFor} period={period} isAdmin phone={staffPhones[statementFor.staffId] ?? null} />}
        </DialogContent>
      </Dialog>

      <AdvanceDialog open={advanceOpen} onOpenChange={setAdvanceOpen} staff={rows.map((r) => ({ id: r.staffId, name: r.name }))} />
      <PayDialog row={paying} period={period} onClose={() => setPaying(null)} />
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

function Statement({ row, period, isAdmin, phone }: { row: CommissionRow; period: { from: string; to: string }; isAdmin: boolean; phone?: string | null }) {
  const [data, setData] = useState<CommissionStatement | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    setData(null);
    void api.commissions.loadStatement(row.staffId, period).then(setData);
  }, [row.staffId, period]);

  if (!data) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Carregando extrato…
      </p>
    );
  }

  const text = [
    `Extrato de comissões — ${row.name}`,
    `Período: ${d(period.from)} a ${d(period.to)}`,
    `Atendimentos: ${row.services}`,
    `Serviços: ${formatCurrency(row.serviceCents)} · Produtos: ${formatCurrency(row.productCents)} · Assinantes: ${formatCurrency(row.subscriptionCents)} · Gorjetas: ${formatCurrency(row.tipCents)}`,
    `Vales: -${formatCurrency(row.advancesCents)}`,
    `A receber: ${formatCurrency(row.toPayCents)}`,
  ].join("\n");

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2 print:hidden">
        <PrintButton label="Imprimir extrato" />
        {isAdmin && phone && (
          <Button asChild variant="outline" size="sm">
            <a href={whatsappLink(phone, text)} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-4" /> Enviar extrato no WhatsApp
            </a>
          </Button>
        )}
      </div>
      {data.entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma comissão neste período.</p>
      ) : (
        <div className="overflow-x-auto rounded-[10px] border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Item</TableHead>
                <TableHead className="hidden sm:table-cell">Cliente</TableHead>
                <TableHead className="text-right">Base</TableHead>
                <TableHead className="text-right">%</TableHead>
                <TableHead className="text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.entries.map((e) => (
                <TableRow key={e.id} className={e.status === "reversed" ? "opacity-50 line-through" : undefined}>
                  <TableCell className="whitespace-nowrap">{formatDate(e.occurredAt)}</TableCell>
                  <TableCell>
                    {e.description}
                    <span className="block text-xs text-muted-foreground">
                      {typeLabels[e.type]} {e.orderNumber && `· #${e.orderNumber}`} {e.status === "paid" && "· pago"}
                    </span>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{e.clientName ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(e.baseCents)}</TableCell>
                  <TableCell className="text-right tabular-nums">{e.percent !== null ? `${e.percent.toLocaleString("pt-BR")}%` : "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(e.amountCents)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium">Vales</p>
          {data.advances.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum vale.</p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {data.advances.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2">
                  <span>
                    {d(a.date)} · {a.note ?? "Vale"} {a.paid && <span className="text-muted-foreground">(descontado)</span>}
                  </span>
                  <span className="flex items-center gap-1 tabular-nums">
                    {formatCurrency(a.amountCents)}
                    {isAdmin && !a.paid && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Remover vale"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            const r = await api.commissions.deleteAdvance(a.id);
                            if (r.ok) {
                              toast.success(r.message);
                              setData(await api.commissions.loadStatement(row.staffId, period));
                            } else toast.error(r.error);
                          })
                        }
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Pagamentos anteriores</p>
          {data.payouts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum pagamento ainda.</p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {data.payouts.map((p) => (
                <li key={p.id} className="flex justify-between gap-2">
                  <span>
                    {d(p.periodStart)} a {d(p.periodEnd)} · {formatDateTime(p.paidAt)}
                  </span>
                  <span className="tabular-nums">{formatCurrency(p.netCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function AdvanceDialog({ open, onOpenChange, staff }: { open: boolean; onOpenChange: (o: boolean) => void; staff: { id: string; name: string }[] }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [staffId, setStaffId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar vale</DialogTitle>
          <DialogDescription>Adiantamento ao barbeiro, descontado no próximo pagamento de comissão.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="Barbeiro">
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent>
                {staff.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor">
              <MoneyInput value={amount} onChange={setAmount} />
            </Field>
            <Field label="Data">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
          <Field label="Observação">
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!staffId || !amount || pending}
            onClick={() =>
              start(async () => {
                const r = await api.commissions.registerAdvance({ staffMemberId: staffId, amount, date, note });
                if (r.ok) {
                  toast.success(r.message);
                  setAmount("");
                  setNote("");
                  onOpenChange(false);
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            Registrar vale
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PayDialog({ row, period, onClose }: { row: CommissionRow | null; period: { from: string; to: string }; onClose: () => void }) {
  const [method, setMethod] = useState("Pix");
  const [pending, start] = useTransition();
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pagar comissão de {row?.name}</DialogTitle>
          <DialogDescription>
            {d(period.from)} a {d(period.to)}: comissões {row && formatCurrency(row.pendingCents)} − vales {row && formatCurrency(row.advancesCents)} ={" "}
            <strong>{row && formatCurrency(row.toPayCents)}</strong>. O valor vira uma despesa paga em “Comissões”.
          </DialogDescription>
        </DialogHeader>
        <Field label="Forma de pagamento">
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["Pix", "Dinheiro", "Transferência"].map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                if (!row) return;
                const r = await api.commissions.payCommissions({ staffMemberId: row.staffId, from: period.from, to: period.to, paymentMethod: method });
                if (r.ok) {
                  toast.success(`Comissão de ${row.name.split(" ")[0]} paga: ${formatCurrency(r.data.netCents)}.`);
                  onClose();
                } else toast.error(r.error);
              })
            }
          >
            Confirmar pagamento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
