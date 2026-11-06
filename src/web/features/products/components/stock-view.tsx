"use client";

import { ArrowLeft, Download, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { PageHeader } from "@/web/components/common/page-header";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/web/components/ui/tabs";
import { centsToInput, formatCurrency, formatDateTime } from "@/shared/format";
import type { ProductRow } from "@/api/modules/products/queries";
import { movementTypeLabels } from "@/shared/schemas/products";
import { stockTone } from "@/web/features/products/components/products-view";
import { api } from "@/web/api/browser";

type Movement = {
  id: string;
  createdAt: Date;
  type: keyof typeof movementTypeLabels;
  quantity: number;
  productName: string;
  userName: string | null;
  supplier: string | null;
  reason: string | null;
  unitCostCents: number | null;
};

export function StockView({
  products,
  movements,
  initialTab,
  canEntry,
  canManage,
}: {
  products: ProductRow[];
  movements: Movement[];
  initialTab: string;
  canEntry: boolean;
  canManage: boolean;
}) {
  const low = products.filter((p) => p.isActive && p.stock <= p.minStock);
  const stockValue = products.reduce((n, p) => n + Math.max(0, p.stock) * p.costCents, 0);

  return (
    <>
      <Link href="/app/produtos" className="mb-4 flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Produtos
      </Link>
      <PageHeader title="Estoque" description={`Valor em estoque (pelo custo): ${formatCurrency(stockValue)}`} />
      <Tabs defaultValue={initialTab}>
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="movimentacoes">Movimentações</TabsTrigger>
          {canEntry && <TabsTrigger value="entrada">Entrada de mercadoria</TabsTrigger>}
          {canManage && <TabsTrigger value="inventario">Inventário</TabsTrigger>}
          <TabsTrigger value="compras">Lista de compras {low.length > 0 && `(${low.length})`}</TabsTrigger>
        </TabsList>

        <TabsContent value="movimentacoes" className="mt-4">
          {movements.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">Nenhuma movimentação ainda.</CardContent>
            </Card>
          ) : (
            <Card className="overflow-hidden p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Qtd.</TableHead>
                    <TableHead className="hidden md:table-cell">Detalhe</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {movements.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(m.createdAt)}</TableCell>
                      <TableCell>{m.productName}</TableCell>
                      <TableCell>{movementTypeLabels[m.type]}</TableCell>
                      <TableCell className={`text-right font-medium tabular-nums ${m.quantity < 0 ? "text-destructive" : "text-success"}`}>
                        {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground md:table-cell">
                        {[m.supplier, m.reason, m.unitCostCents ? `custo ${formatCurrency(m.unitCostCents)}` : null, m.userName].filter(Boolean).join(" · ")}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {canEntry && (
          <TabsContent value="entrada" className="mt-4">
            <EntryForm products={products.filter((p) => p.isActive)} />
          </TabsContent>
        )}
        {canManage && (
          <TabsContent value="inventario" className="mt-4">
            <InventoryForm products={products.filter((p) => p.isActive)} />
          </TabsContent>
        )}

        <TabsContent value="compras" className="mt-4">
          {low.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">Tudo em dia: nenhum produto abaixo do mínimo.</CardContent>
            </Card>
          ) : (
            <Card className="grid gap-3 p-4">
              <div className="flex justify-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    const csv =
                      "﻿Produto;Marca;Estoque;Mínimo;Comprar (sugestão)\r\n" +
                      low.map((p) => [p.name, p.brand ?? "", p.stock, p.minStock, Math.max(p.minStock * 2 - p.stock, 1)].join(";")).join("\r\n");
                    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "lista-de-compras.csv";
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download className="size-4" /> Baixar lista
                </Button>
              </div>
              <ul className="divide-y">
                {low.map((p) => {
                  const st = stockTone(p);
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span>
                        {p.name} {p.brand && <span className="text-muted-foreground">· {p.brand}</span>}
                      </span>
                      <span className="flex items-center gap-2 tabular-nums">
                        {st && <StatusBadge tone={st.tone}>{st.label}</StatusBadge>}
                        {p.stock} / mín. {p.minStock}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

function EntryForm({ products }: { products: ProductRow[] }) {
  const [supplier, setSupplier] = useState("");
  const [items, setItems] = useState([{ productId: "", quantity: "1", unitCost: "" }]);
  const [pending, start] = useTransition();

  return (
    <Card>
      <CardContent className="grid gap-4 p-5">
        <Field label="Fornecedor">
          <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Ex.: Distribuidora X" />
        </Field>
        {items.map((it, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_100px_140px_auto] sm:items-end">
            <Field label={i === 0 ? "Produto" : ""}>
              <Select
                value={it.productId}
                onValueChange={(v) => {
                  const p = products.find((x) => x.id === v);
                  setItems((list) => list.map((x, j) => (j === i ? { ...x, productId: v, unitCost: p?.costCents ? centsToInput(p.costCents) : x.unitCost } : x)));
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Escolha o produto" />
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={i === 0 ? "Qtd." : ""}>
              <Input type="number" min={1} value={it.quantity} onChange={(e) => setItems((l) => l.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
            </Field>
            <Field label={i === 0 ? "Custo unitário" : ""}>
              <MoneyInput value={it.unitCost} onChange={(v) => setItems((l) => l.map((x, j) => (j === i ? { ...x, unitCost: v } : x)))} />
            </Field>
            <Button variant="ghost" size="icon" aria-label="Remover item" disabled={items.length === 1} onClick={() => setItems((l) => l.filter((_, j) => j !== i))}>
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="outline" onClick={() => setItems((l) => [...l, { productId: "", quantity: "1", unitCost: "" }])}>
            <Plus className="size-4" /> Adicionar item
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await api.products.registerStockEntry({
                  supplier,
                  items: items.filter((x) => x.productId).map((x) => ({ productId: x.productId, quantity: Number(x.quantity), unitCost: x.unitCost })),
                });
                if (r.ok) {
                  toast.success(r.message);
                  setItems([{ productId: "", quantity: "1", unitCost: "" }]);
                  setSupplier("");
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            Registrar entrada
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function InventoryForm({ products }: { products: ProductRow[] }) {
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardContent className="grid gap-4 p-5">
        <p className="text-sm text-muted-foreground">Conte o que há na prateleira e digite. Só os produtos preenchidos serão ajustados.</p>
        <div className="divide-y rounded-[10px] border">
          {products.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="text-sm">
                {p.name} <span className="text-muted-foreground">· sistema: {p.stock}</span>
              </span>
              <Input
                type="number"
                min={0}
                className="h-9 w-24 text-right tabular-nums"
                aria-label={`Contagem de ${p.name}`}
                value={counts[p.id] ?? ""}
                onChange={(e) => setCounts((c) => ({ ...c, [p.id]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const list = Object.entries(counts)
                  .filter(([, v]) => v !== "")
                  .map(([productId, v]) => ({ productId, counted: Number(v) }));
                if (!list.length) return void toast.error("Preencha a contagem de pelo menos um produto.");
                const r = await api.products.applyInventory({ counts: list });
                if (r.ok) {
                  toast.success(`${r.message} ${r.data.adjusted} produto(s) ajustado(s).`);
                  setCounts({});
                } else toast.error(r.error);
              })
            }
          >
            Aplicar inventário
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
