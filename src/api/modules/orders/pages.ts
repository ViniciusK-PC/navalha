import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { staffMembers } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { getBaseUrl } from "@/api/lib/url";
import { getOrderDetail, listOpenOrders, listOrderHistory, type HistoryFilters } from "@/api/modules/orders/queries";

/** Tela de comandas: abertas, histórico filtrado e a lista de barbeiros para o filtro. */
export async function getOrdersPage(filters: HistoryFilters) {
  const ctx = await requireActionContext("orders.view", { read: true });
  const db = await getDb();
  const [open, history, barbers] = await Promise.all([
    listOpenOrders(ctx),
    listOrderHistory(ctx, filters),
    db
      .select({ id: staffMembers.id, fullName: staffMembers.fullName })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, ctx.organization.id), eq(staffMembers.isBarber, true), isNull(staffMembers.deletedAt)))
      .orderBy(asc(staffMembers.sortOrder)),
  ]);
  return { open, history, barbers };
}

/** Comanda aberta/fechada. Barbeiro só vê comandas dele. Retorna null se não existir. */
export async function getOrderPage(orderId: string) {
  const ctx = await requireActionContext("orders.view", { read: true });
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const detail = await getOrderDetail(ctx, orderId, await getBaseUrl());
  if (!detail) return null;
  if (ctx.role === "barber") {
    const mine = detail.items.length === 0 ? detail.order.openedBy === ctx.user.id : detail.items.some((i) => i.staffMemberId === ctx.staffMember?.id);
    if (!mine) return null;
  }
  return detail;
}

/** Recibo: só de comandas fechadas. */
export async function getReceiptPage(orderId: string) {
  const ctx = await requireActionContext("orders.view", { read: true });
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const detail = await getOrderDetail(ctx, orderId, await getBaseUrl());
  return detail && detail.order.status === "closed" ? detail : null;
}
