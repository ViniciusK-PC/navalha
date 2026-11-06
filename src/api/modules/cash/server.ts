import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { Db, Tx } from "@/api/db";
import { cashMovements, cashSessions, orderPayments, orders, paymentMethods } from "@/api/db/schema";

export type MethodTotal = { methodId: string; label: string; kind: string; amountCents: number; count: number };

/** Totais da sessão de caixa por forma de pagamento e o dinheiro esperado na gaveta. */
export async function sessionSummary(db: Db | Tx, sessionId: string) {
  const [session] = await db.select().from(cashSessions).where(eq(cashSessions.id, sessionId));
  const byMethod = await db
    .select({
      methodId: paymentMethods.id,
      label: paymentMethods.label,
      kind: paymentMethods.kind,
      amountCents: sql<number>`coalesce(sum(${orderPayments.amountCents}), 0)::int`,
      count: sql<number>`count(distinct ${orders.id})::int`,
    })
    .from(orderPayments)
    .innerJoin(orders, eq(orders.id, orderPayments.orderId))
    .innerJoin(paymentMethods, eq(paymentMethods.id, orderPayments.paymentMethodId))
    .where(and(eq(orders.cashSessionId, sessionId), eq(orders.status, "closed")))
    .groupBy(paymentMethods.id, paymentMethods.label, paymentMethods.kind);
  const [tips] = await db
    .select({
      tips: sql<number>`coalesce(sum(${orders.tipCents}), 0)::int`,
      orders: sql<number>`count(*)::int`,
    })
    .from(orders)
    .where(and(eq(orders.cashSessionId, sessionId), eq(orders.status, "closed")));
  const movements = await db.select().from(cashMovements).where(eq(cashMovements.cashSessionId, sessionId));
  const deposits = movements.filter((m) => m.type === "deposit").reduce((n, m) => n + m.amountCents, 0);
  const withdrawals = movements.filter((m) => m.type === "withdrawal").reduce((n, m) => n + m.amountCents, 0);
  const cashSales = byMethod.filter((m) => m.kind === "cash").reduce((n, m) => n + Number(m.amountCents), 0);
  const expectedCash = session.openingAmountCents + cashSales + deposits - withdrawals;
  return {
    session,
    byMethod: byMethod.map((m) => ({ ...m, amountCents: Number(m.amountCents), count: Number(m.count) })) as MethodTotal[],
    movements,
    deposits,
    withdrawals,
    expectedCash,
    tipsCents: Number(tips?.tips ?? 0),
    ordersCount: Number(tips?.orders ?? 0),
    totalCents: byMethod.reduce((n, m) => n + Number(m.amountCents), 0),
  };
}
