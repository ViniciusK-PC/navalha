"use client";

import { MoreHorizontal, Package, PackagePlus, Pencil, Plus, Power, SearchX, SlidersHorizontal, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { EmptyState } from "@/web/components/common/empty-state";
import { Field } from "@/web/components/common/field";
import { useUrlFilters } from "@/web/components/common/filter-bar";
import { PageHeader } from "@/web/components/common/page-header";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card } from "@/web/components/ui/card";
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
import { formatCurrency } from "@/shared/format";
import type { ProductRow } from "@/api/modules/products/queries";
import { productCategoryLabels } from "@/shared/schemas/products";
import { ProductFormSheet } from "@/web/features/products/components/product-form-sheet";
import { api } from "@/web/api/browser";

export function stockTone(p: { stock: number; minStock: number }) {
  if (p.stock <= 0) return { tone: "danger" as const, label: "Esgotado" };
  if (p.stock <= p.minStock) return { tone: "warning" as const, label: "Estoque baixo" };
  return null;
}

export function ProductsView({
  rows,
  total,
  canManage,
  canEntry,
  filters,
}: {
  rows: ProductRow[];
  total: number;
  canManage: boolean;
  canEntry: boolean;
  filters: React.ReactNode;
}) {
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<ProductRow | null>(null);
  const [adjusting, setAdjusting] = useState<ProductRow | null>(null);
  const { clear } = useUrlFilters();

  return (
    <>
      <PageHeader
        title="Produtos"
        description="Pomadas, óleos, bebidas e tudo o que a barbearia vende ou usa."
        actions={
          <>
            {canEntry && (
              <Button asChild variant="outline">
                <Link href="/app/estoque?aba=entrada">
                  <PackagePlus className="size-4" /> Entrada de mercadoria
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/app/estoque">Estoque</Link>
            </Button>
            {canManage && (
              <Button
                onClick={() => {
                  setEditing(null);
                  setOpen(true);
                }}
              >
                <Plus className="size-4" /> Novo produto
              </Button>
            )}
          </>
        }
      />
      {total > 0 && filters}
      {total === 0 ? (
        <EmptyState
          icon={Package}
          title="Nenhum produto cadastrado"
          description="Cadastre o que você vende no balcão para controlar o estoque e as comissões."
          action={
            canManage && (
              <Button onClick={() => setOpen(true)}>
                <Plus className="size-4" /> Cadastrar produto
              </Button>
            )
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Nenhum produto encontrado"
          action={
            <Button variant="outline" onClick={() => clear(["q", "categoria", "estoque"])}>
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <Card className="divide-y overflow-hidden p-0">
          {rows.map((p) => {
            const st = stockTone(p);
            return (
              <div key={p.id} className="flex items-center gap-3 p-3 sm:p-4">
                <div className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-primary-soft text-accent-text">
                  {p.imageUrl ? <Image src={p.imageUrl} alt="" fill sizes="48px" className="object-cover" unoptimized /> : <Package className="size-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{p.name}</p>
                    {!p.isActive && <StatusBadge>Inativo</StatusBadge>}
                    {p.internalUse && <StatusBadge tone="info">Uso interno</StatusBadge>}
                    {st && <StatusBadge tone={st.tone}>{st.label}</StatusBadge>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {productCategoryLabels[p.category]}
                    {p.brand && ` · ${p.brand}`}
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold tabular-nums">{formatCurrency(p.priceCents)}</p>
                  <p className="text-muted-foreground tabular-nums">
                    {p.stock} em estoque
                  </p>
                </div>
                {canManage && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${p.name}`}>
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => {
                          setEditing(p);
                          setOpen(true);
                        }}
                      >
                        <Pencil className="size-4" /> Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setAdjusting(p)}>
                        <SlidersHorizontal className="size-4" /> Ajustar estoque
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={async () => {
                          const r = await api.products.setProductActive(p.id, !p.isActive);
                          if (r.ok) toast.success(r.message);
                          else toast.error(r.error);
                        }}
                      >
                        <Power className="size-4" /> {p.isActive ? "Desativar" : "Ativar"}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(p)}>
                        <Trash2 className="size-4" /> Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            );
          })}
        </Card>
      )}

      {canManage && <ProductFormSheet open={open} onOpenChange={setOpen} product={editing} />}
      <AdjustDialog product={adjusting} onClose={() => setAdjusting(null)} />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Excluir “${toDelete?.name}”?`}
        description="Se o produto já teve vendas ou movimentações, ele será apenas desativado para manter o histórico."
        confirmLabel="Excluir produto"
        destructive
        onConfirm={async () => {
          if (!toDelete) return;
          const r = await api.products.deleteProduct(toDelete.id);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        }}
      />
    </>
  );
}

function AdjustDialog({ product, onClose }: { product: ProductRow | null; onClose: () => void }) {
  const [type, setType] = useState<"adjustment" | "loss" | "internal_use">("loss");
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState("");
  const [confirmNegative, setConfirmNegative] = useState<number | null>(null);

  async function submit(allowNegative = false): Promise<void> {
    if (!product) return;
    const r = await api.products.adjustStock({ productId: product.id, type, quantity: Number(qty), reason }, allowNegative);
    if (!r.ok) {
      toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
      return;
    }
    if (r.data.wouldBeNegative !== undefined) {
      setConfirmNegative(r.data.wouldBeNegative);
      return;
    }
    toast.success(r.message);
    setConfirmNegative(null);
    setReason("");
    onClose();
  }

  return (
    <>
      <Dialog open={!!product} onOpenChange={(o) => !o && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajustar estoque · {product?.name}</DialogTitle>
            <DialogDescription>Estoque atual: {product?.stock} unidade(s).</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Field label="Tipo">
              <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="loss">Perda / avaria (sai do estoque)</SelectItem>
                  <SelectItem value="internal_use">Uso interno (sai do estoque)</SelectItem>
                  <SelectItem value="adjustment">Ajuste manual (+ entra / − sai)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Quantidade" hint={type === "adjustment" ? "Use número negativo para tirar do estoque." : undefined}>
              <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} />
            </Field>
            <Field label="Motivo" required>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: frasco quebrou" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button onClick={() => void submit()}>Salvar ajuste</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmNegative !== null}
        onOpenChange={(o) => !o && setConfirmNegative(null)}
        title="O estoque vai ficar negativo"
        description={`Depois deste ajuste o estoque ficará em ${confirmNegative}. Confirme se a contagem está correta.`}
        confirmLabel="Ajustar mesmo assim"
        onConfirm={() => submit(true)}
      />
    </>
  );
}
