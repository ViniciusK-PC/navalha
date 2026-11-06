"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { Field } from "@/web/components/common/field";
import { ImageUpload } from "@/web/components/common/image-upload";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/web/components/ui/sheet";
import { Switch } from "@/web/components/ui/switch";
import { useActionForm } from "@/web/hooks/use-action-form";
import { centsToInput, formatCurrency, parseCurrencyToCents } from "@/shared/format";
import type { ProductRow } from "@/api/modules/products/queries";
import { PRODUCT_CATEGORIES, productCategoryLabels, productSchema, type ProductInput } from "@/shared/schemas/products";
import { api } from "@/web/api/browser";

function toForm(p: ProductRow | null): ProductInput {
  return {
    id: p?.id,
    name: p?.name ?? "",
    category: p?.category ?? "hair",
    brand: p?.brand ?? "",
    barcode: p?.barcode ?? "",
    cost: p ? centsToInput(p.costCents) : "",
    price: p ? centsToInput(p.priceCents) : "",
    minStock: p?.minStock ?? 2,
    initialStock: 0,
    commissionPercent: p?.commissionPercent ?? "",
    internalUse: p?.internalUse ?? false,
    isActive: p?.isActive ?? true,
    imageUrl: p?.imageUrl ?? null,
  };
}

export function ProductFormSheet({ open, onOpenChange, product }: { open: boolean; onOpenChange: (o: boolean) => void; product: ProductRow | null }) {
  const form = useForm<ProductInput>({ resolver: zodResolver(productSchema), defaultValues: toForm(product) });
  const { onSubmit, pending } = useActionForm(form, api.products.saveProduct, { onSuccess: () => onOpenChange(false) });
  const errors = form.formState.errors;
  const cost = parseCurrencyToCents(form.watch("cost") ?? "");
  const price = parseCurrencyToCents(form.watch("price") ?? "");
  const margin = price > 0 ? Math.round(((price - cost) / price) * 100) : null;

  useEffect(() => {
    if (open) form.reset(toForm(product));
  }, [open, product, form]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>{product ? "Editar produto" : "Novo produto"}</SheetTitle>
          <SheetDescription>Produtos vendidos no balcão ou usados nos atendimentos.</SheetDescription>
        </SheetHeader>
        <form id="product-form" onSubmit={onSubmit} noValidate className="grid gap-4 p-4">
          <div className="flex items-center gap-4">
            <Controller
              control={form.control}
              name="imageUrl"
              render={({ field }) => <ImageUpload value={field.value} onChange={field.onChange} upload={api.products.uploadProductImage} label="Foto do produto" />}
            />
            <p className="text-sm text-muted-foreground">Foto opcional.</p>
          </div>
          <Field label="Nome" htmlFor="pname" error={errors.name?.message} required>
            <Input id="pname" {...form.register("name")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria">
              <Controller
                control={form.control}
                name="category"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRODUCT_CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {productCategoryLabels[c]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field label="Marca">
              <Input {...form.register("brand")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Custo">
              <Controller control={form.control} name="cost" render={({ field }) => <MoneyInput {...field} value={field.value ?? ""} />} />
            </Field>
            <Field label="Preço de venda" error={errors.price?.message} required>
              <Controller control={form.control} name="price" render={({ field }) => <MoneyInput {...field} />} />
            </Field>
            <Field label="Margem">
              <p className="flex h-10 items-center text-sm tabular-nums">
                {margin === null ? "—" : `${margin}% · ${formatCurrency(price - cost)}`}
              </p>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Estoque mínimo" error={errors.minStock?.message} hint="Avisa quando ficar abaixo.">
              <Input type="number" min={0} {...form.register("minStock")} />
            </Field>
            {!product && (
              <Field label="Estoque inicial" hint="Quantidade que você tem hoje.">
                <Input type="number" min={0} {...form.register("initialStock")} />
              </Field>
            )}
            <Field label="Comissão (%)" hint="Vazio = padrão do barbeiro.">
              <Input type="number" min={0} max={100} step="0.5" {...form.register("commissionPercent")} />
            </Field>
          </div>
          <Field label="Código de barras (EAN)">
            <Input inputMode="numeric" {...form.register("barcode")} />
          </Field>
          <label className="flex items-center justify-between gap-4 rounded-[10px] border p-3">
            <span>
              <span className="block text-sm">Uso interno</span>
              <span className="block text-xs text-muted-foreground">Consumível (ex.: lâminas). Não aparece para venda.</span>
            </span>
            <Controller control={form.control} name="internalUse" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
          </label>
          <label className="flex items-center justify-between gap-4 rounded-[10px] border p-3">
            <span className="text-sm">Produto ativo</span>
            <Controller control={form.control} name="isActive" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
          </label>
        </form>
        <SheetFooter className="sticky bottom-0 flex-row justify-end border-t bg-background">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <SubmitButton form="product-form" loading={pending}>
            {product ? "Salvar" : "Cadastrar produto"}
          </SubmitButton>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
