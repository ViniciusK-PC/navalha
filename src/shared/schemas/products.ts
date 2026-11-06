import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { zOptionalText, zRequiredText } from "@/shared/validators";

export const PRODUCT_CATEGORIES = ["hair", "beard", "drinks", "accessories", "other"] as const;
export const productCategoryLabels: Record<(typeof PRODUCT_CATEGORIES)[number], string> = {
  hair: "Cabelo",
  beard: "Barba",
  drinks: "Bebidas",
  accessories: "Acessórios",
  other: "Outros",
};

export const productSchema = z.object({
  id: z.string().uuid().optional(),
  name: zRequiredText(80),
  category: z.enum(PRODUCT_CATEGORIES),
  brand: zOptionalText(60),
  barcode: zOptionalText(40),
  cost: z.string().optional(),
  price: z.string().min(1, messages.required),
  minStock: z.coerce.number().int().min(0, "Mínimo 0.").max(100000),
  initialStock: z.coerce.number().int().min(0).max(100000).optional(),
  commissionPercent: z.union([z.literal(""), z.coerce.number().min(0).max(100)]).optional(),
  internalUse: z.boolean(),
  isActive: z.boolean(),
  imageUrl: z.string().nullable(),
});
export type ProductInput = z.input<typeof productSchema>;

export const stockEntrySchema = z.object({
  supplier: zOptionalText(80),
  items: z
    .array(
      z.object({
        productId: z.string().uuid("Escolha o produto."),
        quantity: z.coerce.number().int().min(1, "Mínimo 1."),
        unitCost: z.string().optional(),
      }),
    )
    .min(1, "Adicione pelo menos um item."),
});
export type StockEntryInput = z.input<typeof stockEntrySchema>;

export const adjustmentSchema = z.object({
  productId: z.string().uuid(),
  type: z.enum(["adjustment", "loss", "internal_use"]),
  quantity: z.coerce.number().int().refine((n) => n !== 0, "Informe a quantidade."),
  reason: zRequiredText(200),
});
export type AdjustmentInput = z.input<typeof adjustmentSchema>;

export const inventorySchema = z.object({
  counts: z.array(z.object({ productId: z.string().uuid(), counted: z.coerce.number().int().min(0) })).min(1),
});
export type InventoryInput = z.input<typeof inventorySchema>;

export const movementTypeLabels = {
  purchase: "Entrada / compra",
  sale: "Venda",
  adjustment: "Ajuste",
  internal_use: "Uso interno",
  loss: "Perda / avaria",
  sale_reversal: "Estorno de venda",
} as const;
