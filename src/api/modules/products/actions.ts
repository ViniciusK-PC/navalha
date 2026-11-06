import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { orderItems, products, stockMovements } from "@/api/db/schema";
import { parseCurrencyToCents } from "@/shared/format";
import { saveUpload } from "@/api/lib/uploads";
import { stockOf } from "@/api/modules/products/queries";
import {
  adjustmentSchema,
  inventorySchema,
  productSchema,
  stockEntrySchema,
  type AdjustmentInput,
  type InventoryInput,
  type ProductInput,
  type StockEntryInput,
} from "@/shared/schemas/products";


export async function saveProduct(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("products.manage");
    const data = parseInput(productSchema, input);
    const orgId = ctx.organization.id;
    const priceCents = parseCurrencyToCents(data.price);
    if (priceCents <= 0 && !data.internalUse) throw new ActionError("Informe o preço de venda.", { price: "Informe o preço de venda." });
    const values = {
      name: data.name,
      category: data.category,
      brand: data.brand || null,
      barcode: data.barcode || null,
      costCents: data.cost ? parseCurrencyToCents(data.cost) : 0,
      priceCents,
      minStock: data.minStock,
      commissionPercent: data.commissionPercent === "" || data.commissionPercent === undefined ? null : data.commissionPercent,
      internalUse: data.internalUse,
      isActive: data.isActive,
      imageUrl: data.imageUrl,
    };
    const db = await getDb();
    const id = await db.transaction(async (tx) => {
      if (data.id) {
        const [updated] = await tx
          .update(products)
          .set(values)
          .where(and(eq(products.id, data.id), eq(products.organizationId, orgId), isNull(products.deletedAt)))
          .returning({ id: products.id });
        if (!updated) throw new ActionError("Produto não encontrado.");
        return updated.id;
      }
      const [created] = await tx.insert(products).values({ ...values, organizationId: orgId }).returning({ id: products.id });
      if (data.initialStock) {
        await tx.insert(stockMovements).values({
          organizationId: orgId,
          productId: created.id,
          type: "purchase",
          quantity: data.initialStock,
          unitCostCents: values.costCents,
          reason: "Estoque inicial",
          createdBy: ctx.user.id,
        });
      }
      return created.id;
    });
    return { id };
  }, input.id ? "Produto atualizado." : "Produto cadastrado.");
}

export async function setProductActive(id: string, isActive: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("products.manage");
    const db = await getDb();
    await db.update(products).set({ isActive }).where(and(eq(products.id, id), eq(products.organizationId, ctx.organization.id)));
    return undefined;
  }, isActive ? "Produto ativado." : "Produto desativado.");
}

export async function deleteProduct(id: string): Promise<ActionResult<{ deactivated: boolean }>> {
  const result = await runAction(async () => {
    const ctx = await requireActionContext("products.manage");
    const db = await getDb();
    return db.transaction(async (tx) => {
      const [p] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), eq(products.organizationId, ctx.organization.id), isNull(products.deletedAt)));
      if (!p) throw new ActionError("Produto não encontrado.");
      const [[sold], [moved]] = await Promise.all([
        tx.select({ n: count() }).from(orderItems).where(eq(orderItems.productId, id)),
        tx.select({ n: count() }).from(stockMovements).where(eq(stockMovements.productId, id)),
      ]);
      const inUse = sold.n + moved.n > 0;
      await tx
        .update(products)
        .set(inUse ? { isActive: false } : { deletedAt: new Date(), isActive: false })
        .where(eq(products.id, id));
      await audit(tx, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        entityType: "product",
        entityId: id,
        action: inUse ? "deactivated_in_use" : "deleted",
        metadata: { name: p.name },
      });
      return { deactivated: inUse };
    });
  });
  if (result.ok) result.message = result.data.deactivated ? "Produto com histórico: foi desativado em vez de excluído." : "Produto excluído.";
  return result;
}

export async function uploadProductImage(formData: FormData): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("products.manage");
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ActionError("Selecione uma imagem.");
    return { url: await saveUpload(file, { folder: `barbearias/${ctx.organization.id}/produtos`, kind: "image" }) };
  }, "Imagem enviada.");
}

export async function registerStockEntry(input: StockEntryInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("stock.entry");
    const data = parseInput(stockEntrySchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    await db.transaction(async (tx) => {
      const ids = [...new Set(data.items.map((i) => i.productId))];
      const valid = await tx
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.organizationId, orgId), inArray(products.id, ids), isNull(products.deletedAt)));
      if (valid.length !== ids.length) throw new ActionError("Produto inválido na lista.");
      await tx.insert(stockMovements).values(
        data.items.map((i) => ({
          organizationId: orgId,
          productId: i.productId,
          type: "purchase" as const,
          quantity: i.quantity,
          unitCostCents: i.unitCost ? parseCurrencyToCents(i.unitCost) : null,
          supplier: data.supplier || null,
          reason: "Entrada de mercadoria",
          createdBy: ctx.user.id,
        })),
      );
      // Atualiza o custo do produto com o último custo pago.
      for (const i of data.items) {
        if (i.unitCost) await tx.update(products).set({ costCents: parseCurrencyToCents(i.unitCost) }).where(eq(products.id, i.productId));
      }
    });
    return undefined;
  }, "Entrada de mercadoria registrada.");
}

export async function adjustStock(input: AdjustmentInput, allowNegative = false): Promise<ActionResult<{ wouldBeNegative?: number }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("products.manage");
    const data = parseInput(adjustmentSchema, input);
    const orgId = ctx.organization.id;
    const qty = data.type === "adjustment" ? data.quantity : -Math.abs(data.quantity);
    const db = await getDb();
    return db.transaction(async (tx) => {
      const [p] = await tx.select().from(products).where(and(eq(products.id, data.productId), eq(products.organizationId, orgId)));
      if (!p) throw new ActionError("Produto não encontrado.");
      const current = await stockOf(tx, p.id);
      if (current + qty < 0 && !allowNegative) return { wouldBeNegative: current + qty };
      await tx.insert(stockMovements).values({
        organizationId: orgId,
        productId: p.id,
        type: data.type,
        quantity: qty,
        reason: data.reason,
        createdBy: ctx.user.id,
      });
      await audit(tx, { organizationId: orgId, actorId: ctx.user.id, entityType: "stock", entityId: p.id, action: data.type, metadata: { qty, reason: data.reason } });
      return {};
    });
  }, "Estoque ajustado.");
}

export async function applyInventory(input: InventoryInput): Promise<ActionResult<{ adjusted: number }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("products.manage");
    const data = parseInput(inventorySchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    const adjusted = await db.transaction(async (tx) => {
      let n = 0;
      for (const c of data.counts) {
        const [p] = await tx.select({ id: products.id }).from(products).where(and(eq(products.id, c.productId), eq(products.organizationId, orgId)));
        if (!p) continue;
        const diff = c.counted - (await stockOf(tx, p.id));
        if (diff === 0) continue;
        await tx.insert(stockMovements).values({
          organizationId: orgId,
          productId: p.id,
          type: "adjustment",
          quantity: diff,
          reason: "Inventário",
          createdBy: ctx.user.id,
        });
        n++;
      }
      await audit(tx, { organizationId: orgId, actorId: ctx.user.id, entityType: "stock", action: "inventory", metadata: { adjusted: n } });
      return n;
    });
    return { adjusted };
  }, "Inventário aplicado.");
}
