import "server-only";
import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import type { AppContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import {
  appointments,
  cashSessions,
  clients,
  clientSubscriptions,
  loyaltyCards,
  orderItems,
  orderPayments,
  orders,
  paymentMethods,
  products,
  services,
  staffMembers,
  stockMovements,
  subscriptionPlans,
  users,
} from "@/api/db/schema";
import { canSeeClientContact } from "@/shared/permissions";
import { zonedDateTime } from "@/shared/time";
import { normalizeSearch } from "@/shared/validators";
import { reviewToken } from "@/api/modules/scheduling/server";

export async function listOpenOrders(ctx: AppContext) {
  const db = await getDb();
  const rows = await db
    .select({ order: orders, clientName: clients.fullName })
    .from(orders)
    .leftJoin(clients, eq(clients.id, orders.clientId))
    .where(and(eq(orders.organizationId, ctx.organization.id), eq(orders.status, "open")))
    .orderBy(asc(orders.createdAt));
  const ids = rows.map((r) => r.order.id);
  const items = ids.length
    ? await db
        .select({ orderId: orderItems.orderId, description: orderItems.description, staffName: staffMembers.fullName, staffId: orderItems.staffMemberId })
        .from(orderItems)
        .leftJoin(staffMembers, eq(staffMembers.id, orderItems.staffMemberId))
        .where(inArray(orderItems.orderId, ids))
    : [];
  return rows
    .map((r) => {
      const its = items.filter((i) => i.orderId === r.order.id);
      return {
        id: r.order.id,
        number: r.order.number,
        clientName: r.clientName ?? "Venda balcão",
        totalCents: r.order.totalCents,
        createdAt: r.order.createdAt,
        items: its.map((i) => i.description),
        staff: [...new Set(its.map((i) => i.staffName).filter(Boolean))] as string[],
        staffIds: its.map((i) => i.staffId),
        openedBy: r.order.openedBy,
      };
    })
    .filter((o) => ctx.role !== "barber" || o.staffIds.includes(ctx.staffMember?.id ?? "") || (o.staffIds.length === 0 && o.openedBy === ctx.user.id));
}

export type HistoryFilters = { de?: string; ate?: string; barbeiro?: string; status?: string; pagamento?: string; q?: string; pagina?: string };

export async function listOrderHistory(ctx: AppContext, f: HistoryFilters) {
  const db = await getDb();
  const where: SQL[] = [eq(orders.organizationId, ctx.organization.id), sql`${orders.status} <> 'open'`];
  if (f.de) where.push(gte(orders.createdAt, zonedDateTime(f.de, "00:00")));
  if (f.ate) where.push(lt(orders.createdAt, new Date(zonedDateTime(f.ate, "00:00").getTime() + 86_400_000)));
  if (f.status === "fechadas") where.push(eq(orders.status, "closed"));
  if (f.status === "canceladas") where.push(eq(orders.status, "cancelled"));
  if (f.barbeiro) where.push(sql`exists (select 1 from ${orderItems} oi where oi.order_id = "orders"."id" and oi.staff_member_id = ${f.barbeiro})`);
  if (f.pagamento) where.push(sql`exists (select 1 from ${orderPayments} op join ${paymentMethods} pm on pm.id = op.payment_method_id where op.order_id = "orders"."id" and pm.kind = ${f.pagamento})`);
  if (f.q) {
    const q = normalizeSearch(f.q);
    const n = Number(f.q.replace(/\D/g, ""));
    where.push(n ? sql`(${orders.number} = ${n} or ${clients.searchText} ilike ${`%${q}%`})` : ilike(clients.searchText, `%${q}%`));
  }
  if (ctx.role === "barber") {
    where.push(sql`exists (select 1 from ${orderItems} oi where oi.order_id = "orders"."id" and oi.staff_member_id = ${ctx.staffMember?.id ?? null})`);
  }
  const page = Math.max(1, Number(f.pagina) || 1);
  const cond = and(...where);
  const [rows, [totals]] = await Promise.all([
    db
      .select({ order: orders, clientName: clients.fullName })
      .from(orders)
      .leftJoin(clients, eq(clients.id, orders.clientId))
      .where(cond)
      .orderBy(desc(orders.createdAt))
      .limit(25)
      .offset((page - 1) * 25),
    db
      .select({
        n: count(),
        total: sql<number>`coalesce(sum(case when ${orders.status} = 'closed' then ${orders.totalCents} else 0 end), 0)::int`,
      })
      .from(orders)
      .leftJoin(clients, eq(clients.id, orders.clientId))
      .where(cond),
  ]);
  const ids = rows.map((r) => r.order.id);
  const pays = ids.length
    ? await db
        .select({ orderId: orderPayments.orderId, label: paymentMethods.label })
        .from(orderPayments)
        .innerJoin(paymentMethods, eq(paymentMethods.id, orderPayments.paymentMethodId))
        .where(inArray(orderPayments.orderId, ids))
    : [];
  return {
    rows: rows.map((r) => ({
      id: r.order.id,
      number: r.order.number,
      status: r.order.status,
      clientName: r.clientName ?? "Venda balcão",
      totalCents: r.order.totalCents,
      createdAt: r.order.createdAt,
      closedAt: r.order.closedAt,
      methods: [...new Set(pays.filter((p) => p.orderId === r.order.id).map((p) => p.label))],
    })),
    total: Number(totals.n),
    sumCents: Number(totals.total),
    page,
    pages: Math.max(1, Math.ceil(Number(totals.n) / 25)),
  };
}

export async function getOrderDetail(ctx: AppContext, orderId: string, baseUrl: string) {
  const db = await getDb();
  const orgId = ctx.organization.id;
  const [row] = await db
    .select({ order: orders, client: clients, openedByName: users.fullName })
    .from(orders)
    .leftJoin(clients, eq(clients.id, orders.clientId))
    .leftJoin(users, eq(users.id, orders.openedBy))
    .where(and(eq(orders.id, orderId), eq(orders.organizationId, orgId)));
  if (!row) return null;

  const [items, payments, svc, prods, barbers, methods, [session], subs, card, appt] = await Promise.all([
    db
      .select({ item: orderItems, staffName: staffMembers.fullName })
      .from(orderItems)
      .leftJoin(staffMembers, eq(staffMembers.id, orderItems.staffMemberId))
      .where(eq(orderItems.orderId, orderId))
      .orderBy(asc(orderItems.id)),
    db
      .select({ payment: orderPayments, label: paymentMethods.label, kind: paymentMethods.kind })
      .from(orderPayments)
      .innerJoin(paymentMethods, eq(paymentMethods.id, orderPayments.paymentMethodId))
      .where(eq(orderPayments.orderId, orderId)),
    db
      .select({ id: services.id, name: services.name, priceCents: services.priceCents })
      .from(services)
      .where(and(eq(services.organizationId, orgId), eq(services.isActive, true), isNull(services.deletedAt)))
      .orderBy(asc(services.sortOrder)),
    db
      .select({
        id: products.id,
        name: products.name,
        priceCents: products.priceCents,
        barcode: products.barcode,
        stock: sql<number>`coalesce((select sum(m.quantity) from ${stockMovements} m where m.product_id = "products"."id"), 0)::int`,
      })
      .from(products)
      .where(and(eq(products.organizationId, orgId), eq(products.isActive, true), eq(products.internalUse, false), isNull(products.deletedAt)))
      .orderBy(asc(products.name)),
    db
      .select({ id: staffMembers.id, fullName: staffMembers.fullName, nickname: staffMembers.nickname })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isBarber, true), eq(staffMembers.isActive, true), isNull(staffMembers.deletedAt)))
      .orderBy(asc(staffMembers.sortOrder)),
    db.select().from(paymentMethods).where(and(eq(paymentMethods.organizationId, orgId), eq(paymentMethods.isActive, true))).orderBy(asc(paymentMethods.sortOrder)),
    db.select({ id: cashSessions.id }).from(cashSessions).where(and(eq(cashSessions.organizationId, orgId), eq(cashSessions.status, "open"))).limit(1),
    row.client
      ? db
          .select({ planName: subscriptionPlans.name, status: clientSubscriptions.status })
          .from(clientSubscriptions)
          .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, clientSubscriptions.planId))
          .where(and(eq(clientSubscriptions.clientId, row.client.id), inArray(clientSubscriptions.status, ["active", "past_due", "suspended"])))
      : Promise.resolve([]),
    row.client ? db.select().from(loyaltyCards).where(eq(loyaltyCards.clientId, row.client.id)) : Promise.resolve([]),
    row.order.appointmentId ? db.select({ id: appointments.id, status: appointments.status }).from(appointments).where(eq(appointments.id, row.order.appointmentId)) : Promise.resolve([]),
  ]);

  const showContact = canSeeClientContact(ctx.role, ctx.settings);
  const s = ctx.settings;
  return {
    order: row.order,
    openedByName: row.openedByName,
    client: row.client
      ? { id: row.client.id, fullName: row.client.fullName, phone: showContact ? row.client.phoneWhatsapp : null }
      : null,
    subscription: subs[0] ?? null,
    loyalty: s.loyaltyEnabled ? { stamps: card[0]?.stamps ?? 0, rewards: card[0]?.rewardsAvailable ?? 0, required: s.loyaltyStampsRequired } : null,
    items: items.map((i) => ({ ...i.item, staffName: i.staffName })),
    payments: payments.map((p) => ({ ...p.payment, label: p.label, kind: p.kind })),
    services: svc,
    products: prods.map((p) => ({ ...p, stock: Number(p.stock) })),
    barbers,
    methods: methods.map((m) => ({ id: m.id, kind: m.kind, label: m.label, feePercent: m.feePercent })),
    cashOpen: !!session,
    requireOpenCash: s.requireOpenCash,
    pix:
      s.pixKey && s.pixKeyType
        ? { key: s.pixKey, keyType: s.pixKeyType, name: s.pixBeneficiaryName ?? ctx.organization.name, city: s.pixCity ?? ctx.organization.city ?? "BRASIL" }
        : null,
    reviewUrl: appt[0] && row.order.status === "closed" ? `${baseUrl}/avaliar/${reviewToken(appt[0].id)}` : null,
    organizationName: ctx.organization.name,
  };
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;
