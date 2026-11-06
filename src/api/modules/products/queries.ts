import "server-only";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb, type Db, type Tx } from "@/api/db";
import { products, stockMovements, users } from "@/api/db/schema";

export async function stockOf(db: Db | Tx, productId: string): Promise<number> {
  const [row] = await db
    .select({ qty: sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int` })
    .from(stockMovements)
    .where(eq(stockMovements.productId, productId));
  return Number(row?.qty ?? 0);
}

export async function listProducts(organizationId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      product: products,
      stock: sql<number>`coalesce((select sum(m.quantity) from ${stockMovements} m where m.product_id = "products"."id"), 0)::int`,
    })
    .from(products)
    .where(and(eq(products.organizationId, organizationId), isNull(products.deletedAt)))
    .orderBy(asc(products.name));
  return rows.map((r) => ({ ...r.product, stock: Number(r.stock) }));
}

export async function listMovements(organizationId: string, limit = 150) {
  const db = await getDb();
  return db
    .select({ movement: stockMovements, productName: products.name, userName: users.fullName })
    .from(stockMovements)
    .innerJoin(products, eq(products.id, stockMovements.productId))
    .leftJoin(users, eq(users.id, stockMovements.createdBy))
    .where(eq(stockMovements.organizationId, organizationId))
    .orderBy(desc(stockMovements.createdAt))
    .limit(limit);
}

export type ProductRow = Awaited<ReturnType<typeof listProducts>>[number];
