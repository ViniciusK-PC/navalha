import { requireActionContext } from "@/api/lib/auth/context";
import { listMovements, listProducts } from "@/api/modules/products/queries";

/** Lista de produtos (os filtros de busca são aplicados na tela). */
export async function getProductsPage() {
  const ctx = await requireActionContext("products.view", { read: true });
  return listProducts(ctx.organization.id);
}

/** Estoque: produtos com saldo e últimas movimentações. */
export async function getStockPage() {
  const ctx = await requireActionContext("products.view", { read: true });
  const [products, movements] = await Promise.all([listProducts(ctx.organization.id), listMovements(ctx.organization.id)]);
  return {
    products,
    movements: movements.map((m) => ({
      id: m.movement.id,
      createdAt: m.movement.createdAt,
      type: m.movement.type,
      quantity: m.movement.quantity,
      productName: m.productName,
      userName: m.userName,
      supplier: m.movement.supplier,
      reason: m.movement.reason,
      unitCostCents: m.movement.unitCostCents,
    })),
  };
}
