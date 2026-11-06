"use client";

import { ArrowDownCircle, ArrowUpCircle, CalendarClock, ChevronLeft, ChevronRight, Landmark, Pencil, Plus, XCircle } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { BarsChart, DonutChart } from "@/web/components/charts/charts";
import { EmptyState } from "@/web/components/common/empty-state";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { PageHeader } from "@/web/components/common/page-header";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Switch } from "@/web/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/web/components/ui/tabs";
import { centsToInput, formatCurrency, formatDateTime } from "@/shared/format";
import { paymentMethodKindLabels } from "@/shared/i18n/pt-BR";
import { EXPENSE_CATEGORIES, expenseCategoryLabels, type ExpenseCategory } from "@/shared/finance-constants";
import type { MonthResult } from "@/api/modules/finance/queries";
import { api } from "@/web/api/browser";

type Expense = {
  id: string;
  category: ExpenseCategory;
  description: string;
  supplier: string | null;
  amountCents: number;
  dueDate: string;
  status: "pending" | "paid" | "cancelled";
  isRecurring: boolean;
};
type Movement = { id: string; at: Date; kind: "in" | "out"; description: string; amountCents: number; link: string | null };
type Method = { id: string; kind: keyof typeof paymentMethodKindLabels; label: string; feePercent: number; fixedFeeCents: number; settlementDays: number; isActive: boolean };

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonth = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
const d = (iso: string) => iso.split("-").reverse().join("/");

export function FinanceView({
  month,
  result,
  series,
  expenses,
  payables,
  movements,
  methods,
  today,
}: {
  month: string;
  result: MonthResult;
  series: { month: string; receitas: number; despesas: number; resultado: number }[];
  expenses: Expense[];
  payables: Expense[];
  movements: Movement[];
  methods: Method[];
  today: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [editing, setEditing] = useState<Expense | null | "new">(params.get("despesa") ? "new" : null);
  const [editingMethod, setEditingMethod] = useState<Method | null | "new">(null);
  const [pending, start] = useTransition();

  function goMonth(delta: number) {
    const [y, m] = month.split("-").map(Number);
    const total = y * 12 + (m - 1) + delta;
    const next = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
    const q = new URLSearchParams(params.toString());
    q.set("mes", next);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  }

  function run(p: Promise<{ ok: boolean; message?: string; error?: string }>) {
    start(async () => {
      const r = await p;
      if (r.ok) toast.success(r.message);
      else toast.error(r.error);
    });
  }

  const overdue = payables.filter((p) => p.dueDate < today);
  const lines: { label: string; value: number; sign?: "+" | "-"; strong?: boolean }[] = [
    { label: "Serviços", value: result.servicesCents, sign: "+" },
    { label: "Produtos", value: result.productsCents, sign: "+" },
    { label: "Clube de assinatura", value: result.clubCents, sign: "+" },
    { label: "Descontos concedidos", value: result.discountCents, sign: "-" },
    { label: "Receita bruta", value: result.grossCents, strong: true },
    { label: "Taxas de cartão", value: result.feesCents, sign: "-" },
    { label: "Comissões", value: result.commissionsCents, sign: "-" },
    { label: "Custo dos produtos vendidos", value: result.cogsCents, sign: "-" },
    { label: "Despesas do mês", value: result.expensesCents, sign: "-" },
  ];

  return (
    <>
      <PageHeader
        title="Financeiro"
        description="Quanto entrou, quanto saiu e quanto sobrou de verdade."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Lançar despesa
          </Button>
        }
      />
      <div className="mb-4 flex items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Mês anterior" onClick={() => goMonth(-1)}>
          <ChevronLeft className="size-4" />
        </Button>
        <p className="min-w-40 text-center font-medium capitalize">{monthName(month)}</p>
        <Button variant="outline" size="icon" aria-label="Próximo mês" onClick={() => goMonth(1)}>
          <ChevronRight className="size-4" />
        </Button>
      </div>

      <Tabs defaultValue="visao">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="visao">Visão geral</TabsTrigger>
          <TabsTrigger value="movimentacoes">Movimentações</TabsTrigger>
          <TabsTrigger value="despesas">Despesas</TabsTrigger>
          <TabsTrigger value="pagar">Contas a pagar {overdue.length > 0 && `(${overdue.length} atrasada${overdue.length > 1 ? "s" : ""})`}</TabsTrigger>
          <TabsTrigger value="formas">Formas de pagamento</TabsTrigger>
        </TabsList>

        <TabsContent value="visao" className="mt-4 grid gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Receita bruta" value={formatCurrency(result.grossCents)} />
            <Stat label="Comandas fechadas" value={String(result.ordersCount)} />
            <Stat label="Ticket médio" value={formatCurrency(result.ordersCount ? Math.round((result.servicesCents + result.productsCents) / result.ordersCount) : 0)} />
            <Stat label="Lucro estimado" value={formatCurrency(result.resultCents)} tone={result.resultCents < 0 ? "danger" : "success"} />
          </div>
          <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Resultado do mês</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-2 text-sm">
                  {lines.map((l) => (
                    <li key={l.label} className={`flex justify-between tabular-nums ${l.strong ? "border-t pt-2 font-semibold" : ""}`}>
                      <span className={l.strong ? "" : "text-muted-foreground"}>
                        {l.sign === "-" ? "(−) " : l.sign === "+" ? "(+) " : ""}
                        {l.label}
                      </span>
                      <span>{formatCurrency(l.value)}</span>
                    </li>
                  ))}
                  <li className={`flex justify-between border-t pt-2 text-base font-semibold tabular-nums ${result.resultCents < 0 ? "text-destructive" : "text-success"}`}>
                    <span>= Lucro estimado</span>
                    <span>{formatCurrency(result.resultCents)}</span>
                  </li>
                  {result.tipsCents > 0 && (
                    <li className="flex justify-between text-xs text-muted-foreground tabular-nums">
                      <span>Gorjetas recebidas (repassadas aos barbeiros)</span>
                      <span>{formatCurrency(result.tipsCents)}</span>
                    </li>
                  )}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Últimos 6 meses</CardTitle>
              </CardHeader>
              <CardContent>
                <BarsChart
                  data={series.map((s) => ({ mes: shortMonth(s.month), Receitas: s.receitas, Saídas: s.despesas }))}
                  xKey="mes"
                  series={[
                    { key: "Receitas", label: "Receitas" },
                    { key: "Saídas", label: "Saídas" },
                  ]}
                  money
                />
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recebido por forma de pagamento</CardTitle>
            </CardHeader>
            <CardContent>
              <DonutChart data={result.byMethod.map((b) => ({ label: b.label, value: b.totalCents }))} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movimentacoes" className="mt-4">
          {movements.length === 0 ? (
            <EmptyState icon={Landmark} title="Nenhuma movimentação neste mês" />
          ) : (
            <Card className="divide-y p-0">
              {movements.map((m) => (
                <div key={`${m.kind}-${m.id}`} className="flex items-center gap-3 p-3 text-sm">
                  {m.kind === "in" ? <ArrowDownCircle className="size-5 text-success" /> : <ArrowUpCircle className="size-5 text-destructive" />}
                  <div className="min-w-0 flex-1">
                    {m.link ? (
                      <Link href={m.link} className="font-medium hover:underline">
                        {m.description}
                      </Link>
                    ) : (
                      <p className="font-medium">{m.description}</p>
                    )}
                    <p className="text-xs text-muted-foreground">{formatDateTime(m.at)}</p>
                  </div>
                  <span className={`font-semibold tabular-nums ${m.kind === "in" ? "text-success" : "text-destructive"}`}>
                    {m.kind === "in" ? "+" : "−"}
                    {formatCurrency(m.amountCents)}
                  </span>
                </div>
              ))}
            </Card>
          )}
        </TabsContent>

        <TabsContent value="despesas" className="mt-4">
          <ExpensesTable rows={expenses} onEdit={setEditing} onPay={(id) => run(api.finance.payExpense(id))} onCancel={(id) => run(api.finance.cancelExpense(id))} pending={pending} today={today} />
        </TabsContent>

        <TabsContent value="pagar" className="mt-4">
          <ExpensesTable rows={payables} onEdit={setEditing} onPay={(id) => run(api.finance.payExpense(id))} onCancel={(id) => run(api.finance.cancelExpense(id))} pending={pending} today={today} />
        </TabsContent>

        <TabsContent value="formas" className="mt-4 grid gap-3">
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setEditingMethod("new")}>
              <Plus className="size-4" /> Nova forma de pagamento
            </Button>
          </div>
          <Card className="divide-y p-0">
            {methods.map((m) => (
              <div key={m.id} className="flex items-center gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {m.label} {!m.isActive && <StatusBadge>Inativa</StatusBadge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {paymentMethodKindLabels[m.kind]} · taxa {m.feePercent.toLocaleString("pt-BR")}%
                    {m.fixedFeeCents > 0 && ` + ${formatCurrency(m.fixedFeeCents)}`} · recebe em {m.settlementDays} dia(s)
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label={`Editar ${m.label}`} onClick={() => setEditingMethod(m)}>
                  <Pencil className="size-4" />
                </Button>
              </div>
            ))}
          </Card>
        </TabsContent>
      </Tabs>

      <ExpenseDialog value={editing} onClose={() => setEditing(null)} defaultDate={today} />
      <MethodDialog value={editingMethod} onClose={() => setEditingMethod(null)} />
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "danger" | "success" }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`mt-1 text-lg font-semibold tabular-nums ${tone === "danger" ? "text-destructive" : tone === "success" ? "text-success" : ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function ExpensesTable({
  rows,
  onEdit,
  onPay,
  onCancel,
  pending,
  today,
}: {
  rows: Expense[];
  onEdit: (e: Expense) => void;
  onPay: (id: string) => void;
  onCancel: (id: string) => void;
  pending: boolean;
  today: string;
}) {
  if (rows.length === 0) return <EmptyState icon={CalendarClock} title="Nenhuma despesa aqui" />;
  return (
    <Card className="overflow-hidden p-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Vencimento</TableHead>
            <TableHead>Descrição</TableHead>
            <TableHead className="hidden sm:table-cell">Categoria</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead className="text-right">Valor</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((e) => {
            const late = e.status === "pending" && e.dueDate < today;
            return (
              <TableRow key={e.id} className={e.status === "cancelled" ? "opacity-50" : undefined}>
                <TableCell>{d(e.dueDate)}</TableCell>
                <TableCell>
                  {e.description}
                  {e.supplier && <span className="block text-xs text-muted-foreground">{e.supplier}</span>}
                  {e.isRecurring && <span className="block text-xs text-muted-foreground">Repete todo mês</span>}
                </TableCell>
                <TableCell className="hidden sm:table-cell">{expenseCategoryLabels[e.category]}</TableCell>
                <TableCell>
                  <StatusBadge tone={e.status === "paid" ? "success" : e.status === "cancelled" ? "neutral" : late ? "danger" : "warning"}>
                    {e.status === "paid" ? "Paga" : e.status === "cancelled" ? "Cancelada" : late ? "Atrasada" : "Pendente"}
                  </StatusBadge>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatCurrency(e.amountCents)}</TableCell>
                <TableCell className="text-right">
                  {e.status === "pending" && (
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => onPay(e.id)}>
                        Marcar como paga
                      </Button>
                      {e.category !== "commissions" && (
                        <>
                          <Button variant="ghost" size="icon-sm" aria-label="Editar" onClick={() => onEdit(e)}>
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="ghost" size="icon-sm" aria-label="Cancelar" disabled={pending} onClick={() => onCancel(e.id)}>
                            <XCircle className="size-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function ExpenseDialog({ value, onClose, defaultDate }: { value: Expense | null | "new"; onClose: () => void; defaultDate: string }) {
  const editing = value && value !== "new" ? value : null;
  const [category, setCategory] = useState<ExpenseCategory>("rent");
  const [description, setDescription] = useState("");
  const [supplier, setSupplier] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(defaultDate);
  const [paid, setPaid] = useState(false);
  const [recurring, setRecurring] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!value) return;
    setCategory(editing?.category ?? "rent");
    setDescription(editing?.description ?? "");
    setSupplier(editing?.supplier ?? "");
    setAmount(editing ? centsToInput(editing.amountCents) : "");
    setDueDate(editing?.dueDate ?? defaultDate);
    setPaid(editing?.status === "paid");
    setRecurring(editing?.isRecurring ?? false);
  }, [value, editing, defaultDate]);

  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Editar despesa" : "Lançar despesa"}</DialogTitle>
          <DialogDescription>Aluguel, contas, fornecedores e outros gastos da barbearia.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="Categoria">
            <Select value={category} onValueChange={(v) => setCategory(v as ExpenseCategory)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPENSE_CATEGORIES.filter((c) => c !== "commissions").map((c) => (
                  <SelectItem key={c} value={c}>
                    {expenseCategoryLabels[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Descrição" required>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Aluguel de novembro" />
          </Field>
          <Field label="Fornecedor">
            <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor" required>
              <MoneyInput value={amount} onChange={setAmount} />
            </Field>
            <Field label="Vencimento">
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Checkbox checked={paid} onCheckedChange={(v) => setPaid(v === true)} /> Já está paga
          </label>
          <label className="flex items-center gap-3 text-sm">
            <Checkbox checked={recurring} onCheckedChange={(v) => setRecurring(v === true)} /> Repete todo mês (lança automaticamente no próximo mês)
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await api.finance.saveExpense({ id: editing?.id, category, description, supplier, amount, dueDate, paid, isRecurring: recurring });
                if (r.ok) {
                  toast.success(r.message);
                  onClose();
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MethodDialog({ value, onClose }: { value: Method | null | "new"; onClose: () => void }) {
  const editing = value && value !== "new" ? value : null;
  const [kind, setKind] = useState<Method["kind"]>("credit");
  const [label, setLabel] = useState("");
  const [fee, setFee] = useState("0");
  const [fixed, setFixed] = useState("");
  const [days, setDays] = useState("0");
  const [active, setActive] = useState(true);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!value) return;
    setKind(editing?.kind ?? "credit");
    setLabel(editing?.label ?? "");
    setFee(String(editing?.feePercent ?? 0));
    setFixed(editing?.fixedFeeCents ? centsToInput(editing.fixedFeeCents) : "");
    setDays(String(editing?.settlementDays ?? 0));
    setActive(editing?.isActive ?? true);
  }, [value, editing]);

  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? `Editar ${editing.label}` : "Nova forma de pagamento"}</DialogTitle>
          <DialogDescription>A taxa entra no cálculo do lucro e, se configurado, na comissão líquida.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo">
              <Select value={kind} onValueChange={(v) => setKind(v as Method["kind"])}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(paymentMethodKindLabels).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Nome">
              <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex.: Crédito (Stone)" />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Taxa (%)">
              <Input type="number" step="0.01" min={0} value={fee} onChange={(e) => setFee(e.target.value)} />
            </Field>
            <Field label="Taxa fixa">
              <MoneyInput value={fixed} onChange={setFixed} />
            </Field>
            <Field label="Recebe em (dias)">
              <Input type="number" min={0} value={days} onChange={(e) => setDays(e.target.value)} />
            </Field>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            Ativa no caixa
            <Switch checked={active} onCheckedChange={setActive} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await api.finance.savePaymentMethod({ id: editing?.id, kind, label, feePercent: Number(fee), fixedFee: fixed, settlementDays: Number(days), isActive: active });
                if (r.ok) {
                  toast.success(r.message);
                  onClose();
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
