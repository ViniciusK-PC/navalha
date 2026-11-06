import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, ne, sql } from "drizzle-orm";
import { getDb } from "@/api/db";
import { clients, commissionEntries, commissionPayouts, orderItems, orders, staffAdvances, staffMembers } from "@/api/db/schema";
import { zonedDateTime } from "@/shared/time";

export type Period = { from: string; to: string };

function range(p: Period) {
  return { start: zonedDateTime(p.from, "00:00"), end: new Date(zonedDateTime(p.to, "00:00").getTime() + 86_400_000) };
}

export async function commissionSummary(organizationId: string, period: Period, onlyStaffId?: string) {
  const db = await getDb();
  const { start, end } = range(period);
  const staff = await db
    .select({ id: staffMembers.id, fullName: staffMembers.fullName, isActive: staffMembers.isActive })
    .from(staffMembers)
    .where(
      and(
        eq(staffMembers.organizationId, organizationId),
        eq(staffMembers.isBarber, true),
        isNull(staffMembers.deletedAt),
        ...(onlyStaffId ? [eq(staffMembers.id, onlyStaffId)] : []),
      ),
    )
    .orderBy(asc(staffMembers.sortOrder));
  if (!staff.length) return [];
  const ids = staff.map((s) => s.id);

  const [byType, revenue, advances] = await Promise.all([
    db
      .select({
        staffId: commissionEntries.staffMemberId,
        type: commissionEntries.type,
        status: commissionEntries.status,
        total: sql<number>`coalesce(sum(${commissionEntries.amountCents}), 0)::int`,
        n: sql<number>`count(*)::int`,
      })
      .from(commissionEntries)
      .where(
        and(
          inArray(commissionEntries.staffMemberId, ids),
          ne(commissionEntries.status, "reversed"),
          gte(commissionEntries.occurredAt, start),
          lt(commissionEntries.occurredAt, end),
        ),
      )
      .groupBy(commissionEntries.staffMemberId, commissionEntries.type, commissionEntries.status),
    db
      .select({ staffId: orderItems.staffMemberId, total: sql<number>`coalesce(sum(${orderItems.totalCents}), 0)::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(inArray(orderItems.staffMemberId, ids), eq(orders.status, "closed"), gte(orders.closedAt, start), lt(orders.closedAt, end)))
      .groupBy(orderItems.staffMemberId),
    db
      .select({ staffId: staffAdvances.staffMemberId, total: sql<number>`coalesce(sum(${staffAdvances.amountCents}), 0)::int` })
      .from(staffAdvances)
      .where(and(inArray(staffAdvances.staffMemberId, ids), isNull(staffAdvances.payoutId), lte(staffAdvances.date, period.to)))
      .groupBy(staffAdvances.staffMemberId),
  ]);

  return staff.map((s) => {
    const mine = byType.filter((b) => b.staffId === s.id);
    const sum = (type: string, status?: string) =>
      mine.filter((b) => b.type === type && (!status || b.status === status)).reduce((n, b) => n + Number(b.total), 0);
    const pending = mine.filter((b) => b.status === "pending").reduce((n, b) => n + Number(b.total), 0);
    const paid = mine.filter((b) => b.status === "paid").reduce((n, b) => n + Number(b.total), 0);
    const adv = Number(advances.find((a) => a.staffId === s.id)?.total ?? 0);
    return {
      staffId: s.id,
      name: s.fullName,
      isActive: s.isActive,
      services: mine.filter((b) => b.type === "service").reduce((n, b) => n + Number(b.n), 0),
      revenueCents: Number(revenue.find((r) => r.staffId === s.id)?.total ?? 0),
      serviceCents: sum("service"),
      productCents: sum("product"),
      subscriptionCents: sum("subscription"),
      tipCents: sum("tip"),
      pendingCents: pending,
      paidCents: paid,
      advancesCents: adv,
      toPayCents: pending - adv,
    };
  });
}

export async function commissionStatement(organizationId: string, staffMemberId: string, period: Period) {
  const db = await getDb();
  const { start, end } = range(period);
  const [entries, advances, payouts] = await Promise.all([
    db
      .select({
        entry: commissionEntries,
        description: orderItems.description,
        orderNumber: orders.number,
        clientName: clients.fullName,
      })
      .from(commissionEntries)
      .leftJoin(orderItems, eq(orderItems.id, commissionEntries.orderItemId))
      .leftJoin(orders, eq(orders.id, commissionEntries.orderId))
      .leftJoin(clients, eq(clients.id, orders.clientId))
      .where(
        and(
          eq(commissionEntries.organizationId, organizationId),
          eq(commissionEntries.staffMemberId, staffMemberId),
          gte(commissionEntries.occurredAt, start),
          lt(commissionEntries.occurredAt, end),
        ),
      )
      .orderBy(desc(commissionEntries.occurredAt)),
    db
      .select()
      .from(staffAdvances)
      .where(and(eq(staffAdvances.organizationId, organizationId), eq(staffAdvances.staffMemberId, staffMemberId)))
      .orderBy(desc(staffAdvances.date))
      .limit(50),
    db
      .select()
      .from(commissionPayouts)
      .where(and(eq(commissionPayouts.organizationId, organizationId), eq(commissionPayouts.staffMemberId, staffMemberId)))
      .orderBy(desc(commissionPayouts.paidAt))
      .limit(24),
  ]);
  return {
    entries: entries.map((e) => ({
      id: e.entry.id,
      occurredAt: e.entry.occurredAt,
      type: e.entry.type,
      status: e.entry.status,
      baseCents: e.entry.baseCents,
      percent: e.entry.percent,
      amountCents: e.entry.amountCents,
      description: e.description ?? (e.entry.type === "tip" ? "Gorjeta" : "—"),
      orderNumber: e.orderNumber,
      clientName: e.clientName,
    })),
    advances: advances.map((a) => ({ id: a.id, date: a.date, amountCents: a.amountCents, note: a.note, paid: !!a.payoutId })),
    payouts: payouts.map((p) => ({ id: p.id, periodStart: p.periodStart, periodEnd: p.periodEnd, grossCents: p.grossCents, advancesCents: p.advancesCents, netCents: p.netCents, paidAt: p.paidAt, paymentMethod: p.paymentMethod })),
  };
}

export type CommissionRow = Awaited<ReturnType<typeof commissionSummary>>[number];
export type CommissionStatement = Awaited<ReturnType<typeof commissionStatement>>;
