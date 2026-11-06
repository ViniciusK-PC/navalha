"use client";

import { Loader2, Plus, Receipt, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/web/components/common/empty-state";
import { PageHeader } from "@/web/components/common/page-header";
import { Pagination } from "@/web/components/common/pagination";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/web/components/ui/tabs";
import { formatCurrency, formatDateTime, formatRelative } from "@/shared/format";
import { ClientPicker, type PickedClient } from "@/web/features/clients/components/client-picker";
import { api } from "@/web/api/browser";

type OpenOrder = { id: string; number: number; clientName: string; totalCents: number; createdAt: Date; items: string[]; staff: string[] };
type HistoryRow = { id: string; number: number; status: string; clientName: string; totalCents: number; createdAt: Date; closedAt: Date | null; methods: string[] };

export function OrdersView({
  openOrders,
  history,
  canCreate,
  filters,
  defaultTab,
}: {
  openOrders: OpenOrder[];
  history: { rows: HistoryRow[]; total: number; sumCents: number; page: number; pages: number };
  canCreate: boolean;
  filters: React.ReactNode;
  defaultTab: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [newOpen, setNewOpen] = useState(params.get("criar") === "1");
  const [client, setClient] = useState<PickedClient | null>(null);
  const [pending, start] = useTransition();
  const autoStarted = useRef(false);

  // Vindo da agenda (?agendamento=) ou da ficha do cliente (?nova=1&cliente=): abre a comanda direto.
  useEffect(() => {
    if (autoStarted.current || !canCreate) return;
    const appointmentId = params.get("agendamento");
    const clientId = params.get("cliente");
    if (!appointmentId && params.get("nova") !== "1") return;
    autoStarted.current = true;
    start(async () => {
      const r = await api.orders.openOrder({ appointmentId, clientId: appointmentId ? null : clientId });
      if (r.ok) router.replace(`/app/comandas/${r.data.id}`);
      else toast.error(r.error);
    });
  }, [params, canCreate, router]);

  function create(clientId: string | null) {
    start(async () => {
      const r = await api.orders.openOrder({ clientId });
      if (r.ok) router.push(`/app/comandas/${r.data.id}`);
      else toast.error(r.error);
    });
  }

  return (
    <>
      <PageHeader
        title="Comandas"
        description="Atendimentos em andamento, vendas no balcão e histórico."
        actions={
          canCreate && (
            <Button onClick={() => setNewOpen(true)} disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Nova comanda
            </Button>
          )
        }
      />
      <Tabs defaultValue={defaultTab}>
        <TabsList>
          <TabsTrigger value="abertas">Abertas ({openOrders.length})</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
        </TabsList>
        <TabsContent value="abertas" className="mt-4">
          {openOrders.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="Nenhuma comanda aberta"
              description="Abra uma comanda pela agenda (Abrir comanda) ou crie uma agora para uma venda no balcão."
              action={
                canCreate && (
                  <Button onClick={() => setNewOpen(true)}>
                    <Plus className="size-4" /> Nova comanda
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {openOrders.map((o) => (
                <Link key={o.id} href={`/app/comandas/${o.id}`}>
                  <Card className="h-full transition-shadow hover:shadow-md">
                    <CardContent className="grid gap-2 p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">#{o.number}</span>
                        <StatusBadge tone="gold">Aberta · {formatRelative(o.createdAt)}</StatusBadge>
                      </div>
                      <p className="font-semibold">{o.clientName}</p>
                      <p className="line-clamp-2 text-sm text-muted-foreground">{o.items.join(", ") || "Sem itens"}</p>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">{o.staff.join(", ")}</span>
                        <span className="text-lg font-semibold tabular-nums">{formatCurrency(o.totalCents)}</span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="historico" className="mt-4">
          {filters}
          {history.rows.length === 0 ? (
            <EmptyState icon={ShoppingBag} title="Nenhuma comanda encontrada" description="Ajuste o período ou os filtros." />
          ) : (
            <>
              <Card className="overflow-hidden p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead className="hidden sm:table-cell">Data</TableHead>
                      <TableHead className="hidden md:table-cell">Pagamento</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.rows.map((o) => (
                      <TableRow key={o.id} className="cursor-pointer" onClick={() => router.push(`/app/comandas/${o.id}`)}>
                        <TableCell className="tabular-nums">{o.number}</TableCell>
                        <TableCell className="font-medium">{o.clientName}</TableCell>
                        <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDateTime(o.closedAt ?? o.createdAt)}</TableCell>
                        <TableCell className="hidden text-muted-foreground md:table-cell">{o.methods.join(" + ") || "—"}</TableCell>
                        <TableCell>
                          <StatusBadge tone={o.status === "closed" ? "success" : "neutral"}>{o.status === "closed" ? "Fechada" : "Cancelada"}</StatusBadge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(o.totalCents)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={5}>Total das comandas fechadas no filtro</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(history.sumCents)}</TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </Card>
              <Pagination page={history.page} pages={history.pages} total={history.total} label="comandas" />
            </>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova comanda</DialogTitle>
            <DialogDescription>Escolha o cliente ou abra uma venda no balcão sem cliente.</DialogDescription>
          </DialogHeader>
          <ClientPicker value={client} onChange={setClient} />
          <DialogFooter className="gap-2 sm:justify-between">
            <Button variant="outline" disabled={pending} onClick={() => create(null)}>
              Venda balcão (sem cliente)
            </Button>
            <Button disabled={!client || pending} onClick={() => create(client!.id)}>
              Abrir comanda
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
