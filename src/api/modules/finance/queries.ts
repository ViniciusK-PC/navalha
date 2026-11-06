import "server-only";
import { and, asc, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/api/db";
import {
  commissionEntries,
  expenses,
  orderItems,
  orderPayments,
  orders,
  paymentMethods,
  products,
  subscriptionCharges,
} from "@/api/db/schema";
import { zonedDateTime } from "@/shared/time";

function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start: zonedDateTime(`${month}-01`, "00:00"), end: zonedDateTime(`${next}-01`, "00:00"), firstDay: `${month}-01`, nextFirstDay: `${next}-01` };
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** Demonstrativo simplificado do mês (regime de competência pelas datas de fechamento). */
export async function monthResult(organizationId: string, month: string) {
  const db = await getDb();
  const { start, end, firstDay, nextFirstDay } = monthRange(month);
  const closedInMonth = and(eq(orders.organizationId, organizationId), eq(orders.status, "closed"), gte(orders.closedAt, start), lt(orders.closedAt, end));

  const [[items], [orderTotals], [fees], [club], [commissions], [cogs], [exp], byMethod] = await Promise.all([
    db
      .select({
        services: sql<number>`coalesce(sum(case when ${orderItems.itemType} = 'service' then ${orderItems.totalCents} else 0 end), 0)::int`,
        products: sql<number>`coalesce(sum(case when ${orderItems.itemType} = 'product' then ${orderItems.totalCents} else 0 end), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(closedInMonth),
    db
      .select({
        discount: sql<number>`coalesce(sum(${orders.discountCents}), 0)::int`,
        tips: sql<number>`coalesce(sum(${orders.tipCents}), 0)::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(closedInMonth),
    db
      .select({ fees: sql<number>`coalesce(sum(${orderPayments.feeCents}), 0)::int` })
      .from(orderPayments)
      .innerJoin(orders, eq(orders.id, orderPayments.orderId))
      .where(closedInMonth),
    db
      .select({ total: sql<number>`coalesce(sum(${subscriptionCharges.amountCents}), 0)::int` })
      .from(subscriptionCharges)
      .where(and(eq(subscriptionCharges.organizationId, organizationId), eq(subscriptionCharges.status, "paid"), gte(subscriptionCharges.paidAt, start), lt(subscriptionCharges.paidAt, end))),
    db
      .select({ total: sql<number>`coalesce(sum(${commissionEntries.amountCents}), 0)::int` })
      .from(commissionEntries)
      .where(
        and(
          eq(commissionEntries.organizationId, organizationId),
          ne(commissionEntries.status, "reversed"),
          ne(commissionEntries.type, "tip"),
          gte(commissionEntries.occurredAt, start),
          lt(commissionEntries.occurredAt, end),
        ),
      ),
    db
      .select({ total: sql<number>`coalesce(sum(${orderItems.quantity} * ${products.costCents}), 0)::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .where(closedInMonth),
    db
      .select({ total: sql<number>`coalesce(sum(${expenses.amountCents}), 0)::int` })
      .from(expenses)
      .where(
        and(
          eq(expenses.organizationId, organizationId),
          ne(expenses.status, "cancelled"),
          ne(expenses.category, "commissions"), // comissões já entram pela linha própria
          gte(expenses.dueDate, firstDay),
          lt(expenses.dueDate, nextFirstDay),
        ),
      ),
    db
      .select({ label: paymentMethods.label, total: sql<number>`coalesce(sum(${orderPayments.amountCents}), 0)::int` })
      .from(orderPayments)
      .innerJoin(orders, eq(orders.id, orderPayments.orderId))
      .innerJoin(paymentMethods, eq(paymentMethods.id, orderPayments.paymentMethodId))
      .where(closedInMonth)
      .groupBy(paymentMethods.label),
  ]);

  const services = Number(items.services);
  const prods = Number(items.products);
  const discount = Number(orderTotals.discount);
  const clubTotal = Number(club.total);
  const gross = services + prods - discount + clubTotal;
  const result = gross - Number(fees.fees) - Number(commissions.total) - Number(cogs.total) - Number(exp.total);
  return {
    servicesCents: services,
    productsCents: prods,
    discountCents: discount,
    clubCents: clubTotal,
    grossCents: gross,
    tipsCents: Number(orderTotals.tips),
    ordersCount: Number(orderTotals.count),
    feesCents: Number(fees.fees),
    commissionsCents: Number(commissions.total),
    cogsCents: Number(cogs.total),
    expensesCents: Number(exp.total),
    resultCents: result,
    byMethod: byMethod.map((b) => ({ label: b.label, totalCents: Number(b.total) })),
  };
}

export type MonthResult = Awaited<ReturnType<typeof monthResult>>;

export async function lastMonths(organizationId: string, month: string, n = 6) {
  const months = Array.from({ length: n }, (_, i) => shiftMonth(month, i - n + 1));
  const results = [];
  for (const m of months) {
    const r = await monthResult(organizationId, m);
    results.push({ month: m, receitas: r.grossCents, despesas: r.feesCents + r.commissionsCents + r.cogsCents + r.expensesCents, resultado: r.resultCents });
  }
  return results;
}

export async function listExpenses(organizationId: string, month: string) {
  const db = await getDb();
  const { firstDay, nextFirstDay } = monthRange(month);
  return db
    .select()
    .from(expenses)
    .where(and(eq(expenses.organizationId, organizationId), gte(expenses.dueDate, firstDay), lt(expenses.dueDate, nextFirstDay)))
    .orderBy(asc(expenses.dueDate));
}

export async function listPayables(organizationId: string) {
  const db = await getDb();
  return db
    .select()
    .from(expenses)
    .where(and(eq(expenses.organizationId, organizationId), eq(expenses.status, "pending")))
    .orderBy(asc(expenses.dueDate))
    .limit(100);
}

/** Entradas (comandas e mensalidades do clube) e saídas (despesas pagas) do mês. */
export async function listMovements(organizationId: string, month: string) {
  const db = await getDb();
  const { start, end, firstDay, nextFirstDay } = monthRange(month);
  const [ins, clubIns, outs] = await Promise.all([
    db
      .select({ id: orders.id, number: orders.number, at: orders.closedAt, total: orders.totalCents })
      .from(orders)
      .where(and(eq(orders.organizationId, organizationId), eq(orders.status, "closed"), gte(orders.closedAt, start), lt(orders.closedAt, end)))
      .orderBy(desc(orders.closedAt)),
    db
      .select({ id: subscriptionCharges.id, at: subscriptionCharges.paidAt, total: subscriptionCharges.amountCents })
      .from(subscriptionCharges)
      .where(and(eq(subscriptionCharges.organizationId, organizationId), eq(subscriptionCharges.status, "paid"), gte(subscriptionCharges.paidAt, start), lt(subscriptionCharges.paidAt, end))),
    db
      .select()
      .from(expenses)
      .where(and(eq(expenses.organizationId, organizationId), eq(expenses.status, "paid"), gte(expenses.dueDate, firstDay), lt(expenses.dueDate, nextFirstDay))),
  ]);
  return [
    ...ins.map((o) => ({ id: o.id, at: o.at!, kind: "in" as const, description: `Comanda #${o.number}`, amountCents: o.total, link: `/app/comandas/${o.id}` })),
    ...clubIns.map((c) => ({ id: c.id, at: c.at!, kind: "in" as const, description: "Mensalidade do clube", amountCents: c.total, link: "/app/clube" })),
    ...outs.map((e) => ({ id: e.id, at: e.paidAt ?? new Date(`${e.dueDate}T15:00:00Z`), kind: "out" as const, description: e.description, amountCents: e.amountCents, link: null })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
}

export async function listPaymentMethods(organizationId: string) {
  const db = await getDb();
  return db.select().from(paymentMethods).where(eq(paymentMethods.organizationId, organizationId)).orderBy(asc(paymentMethods.sortOrder));
}
