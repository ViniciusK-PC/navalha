"use client";

import { Crown, MessageCircle, MoreHorizontal, Pause, Pencil, Play, Plus, RefreshCw, Repeat, Trash2, Wallet, XCircle } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { EmptyState } from "@/web/components/common/empty-state";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { PageHeader } from "@/web/components/common/page-header";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/web/components/ui/dropdown-menu";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/web/components/ui/tabs";
import { formatCurrency, formatRelative } from "@/shared/format";
import { fillTemplate, whatsappLink } from "@/shared/whatsapp";
import { ClientPicker, type PickedClient } from "@/web/features/clients/components/client-picker";
import { PixCard } from "@/web/features/orders/components/pix-card";
import type { ClubData } from "@/api/modules/club/queries";
import { subscriptionStatusLabels, subscriptionStatusTone } from "@/shared/schemas/club";
import { PlanFormSheet } from "@/web/features/club/components/plan-form-sheet";
import { api } from "@/web/api/browser";

const d = (iso: string) => iso.split("-").reverse().join("/");
const chargeLabel = { pending: "Pendente", paid: "Paga", cancelled: "Cancelada", overdue: "Atrasada" } as const;
const chargeTone = { pending: "warning", paid: "success", cancelled: "neutral", overdue: "danger" } as const;

export function ClubView({
  data,
  canManage,
  canSell,
  chargeTemplate,
  organizationName,
}: {
  data: ClubData;
  canManage: boolean;
  canSell: boolean;
  chargeTemplate: string | null;
  organizationName: string;
}) {
  const [planSheet, setPlanSheet] = useState<{ open: boolean; plan: ClubData["plans"][number] | null }>({ open: false, plan: null });
  const [newSub, setNewSub] = useState(false);
  const [paying, setPaying] = useState<ClubData["charges"][number] | null>(null);
  const [pausing, setPausing] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [changing, setChanging] = useState<ClubData["subscribers"][number] | null>(null);
  const [deletingPlan, setDeletingPlan] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const m = data.metrics;

  function run(p: Promise<{ ok: boolean; message?: string; error?: string }>) {
    start(async () => {
      const r = await p;
      if (r.ok) {
        if (r.message) toast.success(r.message);
      } else toast.error(r.error);
    });
  }

  function remind(c: { clientName: string; clientPhone: string | null; amountCents: number; dueDate: string }) {
    if (!c.clientPhone || !chargeTemplate) return;
    const text = fillTemplate(chargeTemplate, {
      primeiro_nome: c.clientName.split(" ")[0],
      nome: c.clientName,
      barbearia: organizationName,
      valor: formatCurrency(c.amountCents),
      vencimento: d(c.dueDate),
      chave_pix: data.pix?.key ?? "",
    });
    window.open(whatsappLink(c.clientPhone, text), "_blank", "noopener");
  }

  return (
    <>
      <PageHeader
        title="Clube de assinatura"
        description="Mensalidade recorrente com serviços incluídos — receita previsível todo mês."
        actions={
          <>
            {canSell && (
              <Button variant="outline" disabled={pending} onClick={() => run(api.club.generateCharges())}>
                <RefreshCw className="size-4" /> Atualizar cobranças
              </Button>
            )}
            {canManage && (
              <Button variant="outline" onClick={() => setPlanSheet({ open: true, plan: null })}>
                <Plus className="size-4" /> Novo plano
              </Button>
            )}
            {canSell && data.plans.some((p) => p.isActive) && (
              <Button onClick={() => setNewSub(true)}>
                <Crown className="size-4" /> Nova assinatura
              </Button>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Assinantes ativos" value={String(m.activeCount)} />
        <Metric label="Receita recorrente (MRR)" value={formatCurrency(m.mrrCents)} />
        <Metric label="Inadimplentes" value={String(m.overdueCount)} tone={m.overdueCount ? "danger" : undefined} />
        <Metric label="Cancelamentos (30 dias)" value={`${m.churnPercent}%`} />
      </div>

      <Tabs defaultValue={data.plans.length ? "assinantes" : "planos"}>
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="assinantes">Assinantes</TabsTrigger>
          <TabsTrigger value="cobrancas">Cobranças</TabsTrigger>
          <TabsTrigger value="planos">Planos</TabsTrigger>
          <TabsTrigger value="pedidos">Pedidos {data.requests.length > 0 && `(${data.requests.length})`}</TabsTrigger>
          <TabsTrigger value="saude">Saúde do clube</TabsTrigger>
        </TabsList>

        <TabsContent value="assinantes" className="mt-4">
          {data.subscribers.length === 0 ? (
            <EmptyState
              icon={Crown}
              title="Nenhum assinante ainda"
              description={data.plans.length ? "Venda a primeira assinatura para um cliente fiel." : "Crie um plano primeiro, depois cadastre os assinantes."}
              action={
                canSell && data.plans.length > 0 ? (
                  <Button onClick={() => setNewSub(true)}>
                    <Crown className="size-4" /> Nova assinatura
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="overflow-hidden p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Plano</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="hidden md:table-cell">Ciclo atual</TableHead>
                    <TableHead className="hidden sm:table-cell text-right">Usos no ciclo</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.subscribers.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <Link href={`/app/clientes/${s.clientId}`} className="font-medium hover:underline">
                          {s.clientName}
                        </Link>
                      </TableCell>
                      <TableCell>{s.planName}</TableCell>
                      <TableCell>
                        <StatusBadge tone={subscriptionStatusTone[s.status]}>
                          {subscriptionStatusLabels[s.status]}
                          {s.status === "paused" && s.pausedUntil && ` até ${d(s.pausedUntil)}`}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground md:table-cell">
                        {s.status !== "cancelled" ? `${d(s.periodStart)} a ${d(s.periodEnd)}` : "—"}
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums sm:table-cell">{s.status !== "cancelled" ? s.usesInCycle : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(s.priceCents)}</TableCell>
                      <TableCell className="text-right">
                        {(canSell || canManage) && s.status !== "cancelled" && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${s.clientName}`}>
                                <MoreHorizontal className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {s.openCharge && canSell && (
                                <DropdownMenuItem
                                  onSelect={() => {
                                    const c = data.charges.find((x) => x.id === s.openCharge!.id);
                                    if (c) setPaying(c);
                                  }}
                                >
                                  <Wallet className="size-4" /> Registrar pagamento
                                </DropdownMenuItem>
                              )}
                              {s.openCharge && s.clientPhone && chargeTemplate && (
                                <DropdownMenuItem onSelect={() => remind({ clientName: s.clientName, clientPhone: s.clientPhone, amountCents: s.openCharge!.amountCents, dueDate: s.openCharge!.dueDate })}>
                                  <MessageCircle className="size-4" /> Lembrete no WhatsApp
                                </DropdownMenuItem>
                              )}
                              {canManage && (
                                <>
                                  <DropdownMenuItem onSelect={() => setChanging(s)}>
                                    <Repeat className="size-4" /> Trocar plano
                                  </DropdownMenuItem>
                                  {s.status === "paused" ? (
                                    <DropdownMenuItem onSelect={() => run(api.club.resumeSubscription(s.id))}>
                                      <Play className="size-4" /> Retomar
                                    </DropdownMenuItem>
                                  ) : (
                                    <DropdownMenuItem onSelect={() => setPausing(s.id)}>
                                      <Pause className="size-4" /> Pausar
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem variant="destructive" onSelect={() => setCancelling(s.id)}>
                                    <XCircle className="size-4" /> Cancelar assinatura
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="cobrancas" className="mt-4">
          {data.charges.length === 0 ? (
            <EmptyState icon={Wallet} title="Nenhuma cobrança ainda" description="As cobranças são geradas automaticamente a cada ciclo." />
          ) : (
            <Card className="overflow-hidden p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead className="hidden sm:table-cell">Ciclo</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.charges.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <span className="font-medium">{c.clientName}</span>
                        <span className="block text-xs text-muted-foreground">{c.planName}</span>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">
                        {d(c.periodStart)} a {d(c.periodEnd)}
                      </TableCell>
                      <TableCell>{d(c.dueDate)}</TableCell>
                      <TableCell>
                        <StatusBadge tone={chargeTone[c.status as keyof typeof chargeTone]}>{chargeLabel[c.status as keyof typeof chargeLabel]}</StatusBadge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(c.amountCents)}</TableCell>
                      <TableCell className="text-right">
                        {(c.status === "pending" || c.status === "overdue") && canSell && (
                          <div className="flex justify-end gap-1">
                            {c.clientPhone && chargeTemplate && (
                              <Button variant="ghost" size="icon-sm" aria-label="Lembrete no WhatsApp" onClick={() => remind(c)}>
                                <MessageCircle className="size-4" />
                              </Button>
                            )}
                            <Button size="sm" variant="outline" onClick={() => setPaying(c)}>
                              Receber
                            </Button>
                            {canManage && (
                              <Button variant="ghost" size="icon-sm" aria-label="Cancelar cobrança" disabled={pending} onClick={() => run(api.club.cancelCharge(c.id))}>
                                <XCircle className="size-4" />
                              </Button>
                            )}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="planos" className="mt-4">
          {data.plans.length === 0 ? (
            <EmptyState
              icon={Crown}
              title="Nenhum plano criado"
              description="Ex.: “Clube Corte” por R$ 89,90 com cortes ilimitados, no mínimo 7 dias entre usos."
              action={
                canManage && (
                  <Button onClick={() => setPlanSheet({ open: true, plan: null })}>
                    <Plus className="size-4" /> Criar plano
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {data.plans.map((p) => (
                <Card key={p.id}>
                  <CardContent className="grid gap-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-lg font-semibold tabular-nums text-accent-text">{formatCurrency(p.priceCents)}/mês</p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {!p.isActive && <StatusBadge>Inativo</StatusBadge>}
                        {p.isActive && p.showPublic && <StatusBadge tone="info">Na página</StatusBadge>}
                      </div>
                    </div>
                    <ul className="text-sm text-muted-foreground">
                      {p.services.map((s) => (
                        <li key={s.serviceId}>
                          {s.name}: {s.quantity ? `${s.quantity} por mês` : "ilimitado"}
                        </li>
                      ))}
                      {p.minDaysBetweenUses > 0 && <li>Mínimo de {p.minDaysBetweenUses} dias entre usos</li>}
                    </ul>
                    <p className="text-xs text-muted-foreground">{p.subscribers} assinante(s)</p>
                    {canManage && (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => setPlanSheet({ open: true, plan: p })}>
                          <Pencil className="size-4" /> Editar
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setDeletingPlan(p.id)}>
                          <Trash2 className="size-4" /> Excluir
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="pedidos" className="mt-4">
          {data.requests.length === 0 ? (
            <EmptyState icon={Crown} title="Nenhum pedido pendente" description="Clientes que clicam em “Quero assinar” na página de agendamento aparecem aqui." />
          ) : (
            <Card className="divide-y p-0">
              {data.requests.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{r.name}</p>
                    <p className="text-sm text-muted-foreground">
                      Quer o {r.planName ?? "clube"} · {formatRelative(r.createdAt)}
                    </p>
                  </div>
                  {r.phone && (
                    <Button asChild size="sm" variant="outline">
                      <a href={whatsappLink(r.phone, `Olá, ${r.name.split(" ")[0]}! Vi que você quer assinar o ${r.planName ?? "nosso clube"}. Vamos fechar?`)} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="size-4" /> WhatsApp
                      </a>
                    </Button>
                  )}
                  <Button size="sm" disabled={pending} onClick={() => run(api.club.handleSubscriptionRequest(r.id, "handled"))}>
                    Atendido
                  </Button>
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(api.club.handleSubscriptionRequest(r.id, "dismissed"))}>
                    Descartar
                  </Button>
                </div>
              ))}
            </Card>
          )}
        </TabsContent>

        <TabsContent value="saude" className="mt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Recebido do clube (30 dias)" value={formatCurrency(m.revenue30Cents)} />
            <Metric label="Serviços consumidos (30 dias)" value={`${m.uses30} · ${formatCurrency(m.servicesValue30Cents)}`} />
            <Metric label="Uso médio por assinante no ciclo" value={String(m.avgUses).replace(".", ",")} />
            <Metric
              label="Saldo do clube"
              value={formatCurrency(m.revenue30Cents - m.servicesValue30Cents)}
              tone={m.revenue30Cents - m.servicesValue30Cents < 0 ? "danger" : undefined}
            />
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Saldo = o que entrou de mensalidade menos o valor de tabela dos serviços usados. Se ficar negativo, reveja preço ou regras do plano.
          </p>
        </TabsContent>
      </Tabs>

      {canManage && (
        <PlanFormSheet
          open={planSheet.open}
          onOpenChange={(o) => setPlanSheet((s) => ({ ...s, open: o }))}
          plan={planSheet.plan}
          services={data.services}
          barbers={data.barbers}
        />
      )}
      <NewSubscriptionDialog open={newSub} onOpenChange={setNewSub} plans={data.plans.filter((p) => p.isActive)} />
      <PayChargeDialog charge={paying} methods={data.methods} pix={data.pix} onClose={() => setPaying(null)} />
      <PauseDialog id={pausing} onClose={() => setPausing(null)} />
      <CancelDialog id={cancelling} onClose={() => setCancelling(null)} />
      <ChangePlanDialog sub={changing} plans={data.plans.filter((p) => p.isActive)} onClose={() => setChanging(null)} />
      <ConfirmDialog
        open={!!deletingPlan}
        onOpenChange={(o) => !o && setDeletingPlan(null)}
        title="Excluir este plano?"
        description="Se ele já tiver assinantes, será apenas desativado (as assinaturas atuais continuam)."
        confirmLabel="Excluir plano"
        destructive
        onConfirm={async () => {
          if (!deletingPlan) return;
          const r = await api.club.deletePlan(deletingPlan);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        }}
      />
    </>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "danger" }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`mt-1 text-lg font-semibold tabular-nums ${tone === "danger" ? "text-destructive" : ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function NewSubscriptionDialog({ open, onOpenChange, plans }: { open: boolean; onOpenChange: (o: boolean) => void; plans: ClubData["plans"] }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [client, setClient] = useState<PickedClient | null>(null);
  const [planId, setPlanId] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [dueDay, setDueDay] = useState(String(Number(today.slice(8))));
  const [price, setPrice] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova assinatura</DialogTitle>
          <DialogDescription>A primeira cobrança é gerada na hora.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <ClientPicker value={client} onChange={setClient} />
          <Field label="Plano">
            <Select value={planId} onValueChange={setPlanId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Escolha o plano" />
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} · {formatCurrency(p.priceCents)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Início">
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <Field label="Dia de vencimento">
              <Input type="number" min={1} max={31} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
            </Field>
            <Field label="Valor (opcional)" hint="Vazio = preço do plano.">
              <MoneyInput value={price} onChange={setPrice} />
            </Field>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!client || !planId || pending}
            onClick={() =>
              start(async () => {
                const r = await api.club.createSubscription({ clientId: client!.id, planId, startDate, dueDay: Number(dueDay), price });
                if (r.ok) {
                  toast.success(r.message);
                  onOpenChange(false);
                  setClient(null);
                  setPlanId("");
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            Criar assinatura
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PayChargeDialog({
  charge,
  methods,
  pix,
  onClose,
}: {
  charge: ClubData["charges"][number] | null;
  methods: ClubData["methods"];
  pix: ClubData["pix"];
  onClose: () => void;
}) {
  const [methodId, setMethodId] = useState("");
  const [pending, start] = useTransition();
  const method = methods.find((m) => m.id === methodId);
  return (
    <Dialog open={!!charge} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Receber mensalidade</DialogTitle>
          <DialogDescription>
            {charge?.clientName} · {charge?.planName} · {charge && formatCurrency(charge.amountCents)}
          </DialogDescription>
        </DialogHeader>
        <Select value={methodId} onValueChange={setMethodId}>
          <SelectTrigger className="w-full" aria-label="Forma de pagamento">
            <SelectValue placeholder="Forma de pagamento" />
          </SelectTrigger>
          <SelectContent>
            {methods.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {method?.kind === "pix" && pix && charge && <PixCard pix={pix} amountCents={charge.amountCents} txid={`CLUBE${charge.id.slice(0, 8)}`} />}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={!methodId || pending}
            onClick={() =>
              start(async () => {
                if (!charge) return;
                const r = await api.club.registerChargePayment(charge.id, methodId);
                if (r.ok) {
                  toast.success(r.message);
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

function PauseDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [until, setUntil] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pausar assinatura</DialogTitle>
          <DialogDescription>Durante a pausa não há cobrança nem uso. Ela volta sozinha na data escolhida.</DialogDescription>
        </DialogHeader>
        <Field label="Retomar em">
          <Input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={!until || pending}
            onClick={() =>
              start(async () => {
                if (!id) return;
                const r = await api.club.pauseSubscription(id, until);
                if (r.ok) {
                  toast.success(r.message);
                  onClose();
                } else toast.error(r.error);
              })
            }
          >
            Pausar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar assinatura?</DialogTitle>
          <DialogDescription>Cobranças pendentes são canceladas e os benefícios acabam agora.</DialogDescription>
        </DialogHeader>
        <Field label="Motivo">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: mudou de cidade" />
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Voltar
          </Button>
          <Button
            variant="destructive"
            disabled={!reason.trim() || pending}
            onClick={() =>
              start(async () => {
                if (!id) return;
                const r = await api.club.cancelSubscription(id, reason);
                if (r.ok) {
                  toast.success(r.message);
                  setReason("");
                  onClose();
                } else toast.error(r.error);
              })
            }
          >
            Cancelar assinatura
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChangePlanDialog({ sub, plans, onClose }: { sub: ClubData["subscribers"][number] | null; plans: ClubData["plans"]; onClose: () => void }) {
  const [planId, setPlanId] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={!!sub} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Trocar plano de {sub?.clientName}</DialogTitle>
          <DialogDescription>O novo valor vale a partir do próximo ciclo.</DialogDescription>
        </DialogHeader>
        <Select value={planId} onValueChange={setPlanId}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Novo plano" />
          </SelectTrigger>
          <SelectContent>
            {plans
              .filter((p) => p.id !== sub?.planId)
              .map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} · {formatCurrency(p.priceCents)}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={!planId || pending}
            onClick={() =>
              start(async () => {
                if (!sub) return;
                const r = await api.club.changeSubscriptionPlan(sub.id, planId);
                if (r.ok) {
                  toast.success(r.message);
                  onClose();
                } else toast.error(r.error);
              })
            }
          >
            Trocar plano
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
