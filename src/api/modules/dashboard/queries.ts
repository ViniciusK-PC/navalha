import "server-only";
import { FILES_URL_PREFIX } from "@/api/lib/uploads";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm";
import type { AppContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import {
  appointments,
  appointmentServices,
  cashSessions,
  clientPhotos,
  clientPreferences,
  clients,
  clientSubscriptions,
  commissionEntries,
  orderItems,
  orderPayments,
  orders,
  paymentMethods,
  products,
  reviews,
  services,
  staffMembers,
  staffTimeOff,
  staffWorkingHours,
  stockMovements,
  subscriptionCharges,
  walkInQueue,
} from "@/api/db/schema";
import { addDaysISO, addMonthsISO } from "@/api/modules/club/periods";
import { todayISO, zonedDateTime } from "@/shared/time";

const ACTIVE = ["scheduled", "confirmed", "arrived", "in_progress"] as const;
const dayStart = (d: string) => zonedDateTime(d, "00:00");
const weekdayOf = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
const minutesOf = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const pct = (a: number, b: number) => (b > 0 ? a / b : null);

/** Receita (comandas fechadas, sem gorjeta) + mensalidades do clube pagas, entre duas datas. */
async function revenueBetween(orgId: string, start: Date, end: Date) {
  const db = await getDb();
  const [[o], [c]] = await Promise.all([
    db
      .select({ total: sql<number>`coalesce(sum(${orders.totalCents} - ${orders.tipCents}), 0)::int`, count: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(eq(orders.organizationId, orgId), eq(orders.status, "closed"), gte(orders.closedAt, start), lt(orders.closedAt, end))),
    db
      .select({ total: sql<number>`coalesce(sum(${subscriptionCharges.amountCents}), 0)::int` })
      .from(subscriptionCharges)
      .where(and(eq(subscriptionCharges.organizationId, orgId), eq(subscriptionCharges.status, "paid"), gte(subscriptionCharges.paidAt, start), lt(subscriptionCharges.paidAt, end))),
  ]);
  return { orders: Number(o.total), club: Number(c.total), total: Number(o.total) + Number(c.total), count: Number(o.count) };
}

/** Minutos disponíveis (expediente − folgas) e ocupados (agendamentos) entre duas datas. */
export async function occupancy(orgId: string, from: string, days: number, staffId?: string) {
  const db = await getDb();
  const staffFilter = staffId ? [eq(staffWorkingHours.staffMemberId, staffId)] : [];
  const [hours, offs, booked] = await Promise.all([
    db
      .select({ staffId: staffWorkingHours.staffMemberId, weekday: staffWorkingHours.weekday, start: staffWorkingHours.startTime, end: staffWorkingHours.endTime })
      .from(staffWorkingHours)
      .innerJoin(staffMembers, eq(staffMembers.id, staffWorkingHours.staffMemberId))
      .where(and(eq(staffWorkingHours.organizationId, orgId), eq(staffMembers.isActive, true), isNull(staffMembers.deletedAt), ...staffFilter)),
    db
      .select({ start: staffTimeOff.startsAt, end: staffTimeOff.endsAt })
      .from(staffTimeOff)
      .where(
        and(
          eq(staffTimeOff.organizationId, orgId),
          lt(staffTimeOff.startsAt, dayStart(addDaysISO(from, days))),
          gte(staffTimeOff.endsAt, dayStart(from)),
          ...(staffId ? [eq(staffTimeOff.staffMemberId, staffId)] : []),
        ),
      ),
    db
      .select({ minutes: sql<number>`coalesce(sum(extract(epoch from (${appointments.endsAt} - ${appointments.startsAt})) / 60), 0)::int` })
      .from(appointments)
      .where(
        and(
          eq(appointments.organizationId, orgId),
          inArray(appointments.status, [...ACTIVE, "completed"]),
          gte(appointments.startsAt, dayStart(from)),
          lt(appointments.startsAt, dayStart(addDaysISO(from, days))),
          ...(staffId ? [eq(appointments.staffMemberId, staffId)] : []),
        ),
      ),
  ]);
  let available = 0;
  for (let i = 0; i < days; i++) {
    const wd = weekdayOf(addDaysISO(from, i));
    for (const h of hours) if (h.weekday === wd) available += minutesOf(h.end) - minutesOf(h.start);
  }
  for (const o of offs) available -= Math.max(0, (o.end.getTime() - o.start.getTime()) / 60_000);
  return { available: Math.max(0, available), booked: Number(booked[0]?.minutes ?? 0) };
}

/** Dados do painel da administração. */
export async function adminDashboard(ctx: AppContext) {
  const db = await getDb();
  const orgId = ctx.organization.id;
  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);
  const monthFirst = `${today.slice(0, 7)}-01`;
  const prevMonthFirst = addMonthsISO(monthFirst, -1);
  const dayOfMonth = Number(today.slice(8));
  const now = new Date();
  const wd = weekdayOf(today);
  const weekStart = addDaysISO(today, wd === 0 ? -6 : 1 - wd);
  const thirty = new Date(Date.now() - 30 * 86_400_000);

  const [todayRev, sameWeekdays, monthRev, prevMonthRev, apptToday, occToday, occWeek, noShow, club, rating] = await Promise.all([
    revenueBetween(orgId, dayStart(today), dayStart(tomorrow)),
    Promise.all([7, 14, 21, 28].map((d) => revenueBetween(orgId, dayStart(addDaysISO(today, -d)), dayStart(addDaysISO(today, -d + 1))))),
    revenueBetween(orgId, dayStart(monthFirst), dayStart(tomorrow)),
    revenueBetween(orgId, dayStart(prevMonthFirst), dayStart(addDaysISO(addMonthsISO(prevMonthFirst, 0), Math.min(dayOfMonth, 31)))),
    db
      .select({ status: appointments.status, n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(and(eq(appointments.organizationId, orgId), gte(appointments.startsAt, dayStart(today)), lt(appointments.startsAt, dayStart(tomorrow))))
      .groupBy(appointments.status),
    occupancy(orgId, today, 1),
    occupancy(orgId, weekStart, 7),
    db
      .select({
        noShow: sql<number>`count(*) filter (where ${appointments.status} = 'no_show')::int`,
        done: sql<number>`count(*) filter (where ${appointments.status} in ('completed','no_show'))::int`,
      })
      .from(appointments)
      .where(and(eq(appointments.organizationId, orgId), gte(appointments.startsAt, thirty), lt(appointments.startsAt, now))),
    db
      .select({ n: sql<number>`count(*)::int`, mrr: sql<number>`coalesce(sum(${clientSubscriptions.priceCents}), 0)::int` })
      .from(clientSubscriptions)
      .where(and(eq(clientSubscriptions.organizationId, orgId), inArray(clientSubscriptions.status, ["active", "past_due"]))),
    db
      .select({ avg: sql<number | null>`avg(${reviews.rating})::float`, n: sql<number>`count(*)::int` })
      .from(reviews)
      .where(and(eq(reviews.organizationId, orgId), gte(reviews.createdAt, thirty))),
  ]);

  const avgSameWeekday = sameWeekdays.reduce((a, r) => a + r.total, 0) / 4;
  const count = (s: string[]) => apptToday.filter((a) => s.includes(a.status)).reduce((a, r) => a + Number(r.n), 0);

  return {
    kpis: {
      revenueToday: todayRev.total,
      revenueTodayBase: avgSameWeekday,
      revenueMonth: monthRev.total,
      revenueMonthBase: prevMonthRev.total,
      apptsDone: count(["completed"]),
      apptsTotal: count([...ACTIVE, "completed", "no_show"]),
      ticket: monthRev.count ? Math.round(monthRev.orders / monthRev.count) : 0,
      occupancyToday: pct(occToday.booked, occToday.available),
      occupancyWeek: pct(occWeek.booked, occWeek.available),
      noShowRate: pct(Number(noShow[0].noShow), Number(noShow[0].done)),
      subscribers: Number(club[0].n),
      mrr: Number(club[0].mrr),
      rating: rating[0].avg ? Number(rating[0].avg) : null,
      ratingCount: Number(rating[0].n),
    },
  };
}

/** Painel "Agora na barbearia": em atendimento, livre e próximo cliente de cada barbeiro. */
export async function chairsNow(orgId: string) {
  const db = await getDb();
  const today = todayISO();
  const [barbers, appts] = await Promise.all([
    db
      .select({ id: staffMembers.id, name: staffMembers.fullName, nickname: staffMembers.nickname, photoUrl: staffMembers.photoUrl })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isBarber, true), eq(staffMembers.isActive, true), isNull(staffMembers.deletedAt)))
      .orderBy(asc(staffMembers.sortOrder)),
    todayAppointments(orgId),
  ]);
  const now = Date.now();
  return barbers.map((b) => {
    const mine = appts.filter((a) => a.staffMemberId === b.id);
    const current = mine.find((a) => a.status === "in_progress");
    const next = mine.find((a) => ["scheduled", "confirmed", "arrived"].includes(a.status) && a.startsAt.getTime() >= now - 15 * 60_000 && a !== current);
    return {
      id: b.id,
      name: b.nickname || b.name,
      photoUrl: b.photoUrl,
      current: current ? { clientName: current.clientName, startedAt: current.startsAt, services: current.services } : null,
      next: next ? { clientName: next.clientName, startsAt: next.startsAt } : null,
      today,
    };
  });
}

/** Agendamentos de hoje (não cancelados), com nome do cliente, barbeiro e serviços. */
export async function todayAppointments(orgId: string, staffId?: string) {
  const db = await getDb();
  const today = todayISO();
  const rows = await db
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
      status: appointments.status,
      staffMemberId: appointments.staffMemberId,
      clientId: appointments.clientId,
      orderId: appointments.orderId,
      clientName: clients.fullName,
      phone: clients.phoneWhatsapp,
      staffName: staffMembers.fullName,
    })
    .from(appointments)
    .innerJoin(clients, eq(clients.id, appointments.clientId))
    .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
    .where(
      and(
        eq(appointments.organizationId, orgId),
        gte(appointments.startsAt, dayStart(today)),
        lt(appointments.startsAt, dayStart(addDaysISO(today, 1))),
        ne(appointments.status, "cancelled"),
        ...(staffId ? [eq(appointments.staffMemberId, staffId)] : []),
      ),
    )
    .orderBy(asc(appointments.startsAt));
  const svc = rows.length
    ? await db
        .select({ appointmentId: appointmentServices.appointmentId, name: services.name })
        .from(appointmentServices)
        .innerJoin(services, eq(services.id, appointmentServices.serviceId))
        .where(inArray(appointmentServices.appointmentId, rows.map((r) => r.id)))
    : [];
  return rows.map((r) => ({
    ...r,
    services: svc
      .filter((s) => s.appointmentId === r.id)
      .map((s) => s.name)
      .join(" + "),
  }));
}

/** Radar de retorno: quem deve voltar nesta semana e quem sumiu. */
export async function returnRadar(ctx: AppContext, limit = 6) {
  const db = await getDb();
  const def = ctx.settings.defaultReturnDays;
  const expected = sql`${clients.lastVisitAt} + (case when ${clients.visitsCount} >= 3 and ${clients.avgReturnDays} is not null then ${clients.avgReturnDays} else ${def} end) * interval '1 day'`;
  const base = and(eq(clients.organizationId, ctx.organization.id), isNull(clients.deletedAt), isNotNull(clients.lastVisitAt), sql`${clients.phoneWhatsapp} not like 'avulso-%'`);
  const noFuture = sql`not exists (select 1 from ${appointments} a where a.client_id = "clients"."id" and a.starts_at > now() and a.status in ('scheduled','confirmed'))`;
  const cols = { id: clients.id, fullName: clients.fullName, phone: clients.phoneWhatsapp, lastVisitAt: clients.lastVisitAt, consent: clients.marketingConsentAt };
  const [due, gone] = await Promise.all([
    db
      .select({ ...cols, expected: sql<Date>`${expected}`.mapWith((v) => new Date(v)) })
      .from(clients)
      .where(and(base, noFuture, sql`${expected} between now() - interval '7 days' and now() + interval '7 days'`))
      .orderBy(sql`${expected}`)
      .limit(limit),
    db
      .select(cols)
      .from(clients)
      .where(and(base, noFuture, sql`${clients.lastVisitAt} < now() - greatest(2 * coalesce(${clients.avgReturnDays}, ${def}), 60) * interval '1 day'`))
      .orderBy(desc(clients.lastVisitAt))
      .limit(limit),
  ]);
  return { due, gone };
}

/** Aniversariantes dos próximos 7 dias. */
export async function birthdaysThisWeek(orgId: string) {
  const db = await getDb();
  const today = todayISO();
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(today, i).slice(5));
  const rows = await db
    .select({ id: clients.id, fullName: clients.fullName, phone: clients.phoneWhatsapp, birthDate: clients.birthDate })
    .from(clients)
    .where(and(eq(clients.organizationId, orgId), isNull(clients.deletedAt), isNotNull(clients.birthDate), inArray(sql<string>`to_char(${clients.birthDate}, 'MM-DD')`, days)));
  return rows.sort((a, b) => days.indexOf(a.birthDate!.slice(5)) - days.indexOf(b.birthDate!.slice(5)));
}

export async function lowStock(orgId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      minStock: products.minStock,
      stock: sql<number>`coalesce((select sum(m.quantity) from ${stockMovements} m where m.product_id = "products"."id"), 0)::int`,
    })
    .from(products)
    .where(and(eq(products.organizationId, orgId), eq(products.isActive, true), eq(products.internalUse, false), isNull(products.deletedAt), sql`${products.minStock} > 0`));
  return rows.map((r) => ({ ...r, stock: Number(r.stock) })).filter((r) => r.stock <= r.minStock);
}

/** Situação do caixa: aberto desde quando e quanto entrou por forma de pagamento. */
export async function cashSummary(orgId: string) {
  const db = await getDb();
  const [session] = await db
    .select()
    .from(cashSessions)
    .where(and(eq(cashSessions.organizationId, orgId), eq(cashSessions.status, "open")))
    .orderBy(desc(cashSessions.openedAt))
    .limit(1);
  if (!session) return null;
  const byMethod = await db
    .select({ name: paymentMethods.label, total: sql<number>`coalesce(sum(${orderPayments.amountCents} - ${orderPayments.changeCents}), 0)::int` })
    .from(orderPayments)
    .innerJoin(orders, eq(orders.id, orderPayments.orderId))
    .innerJoin(paymentMethods, eq(paymentMethods.id, orderPayments.paymentMethodId))
    .where(and(eq(orders.cashSessionId, session.id), eq(orders.status, "closed")))
    .groupBy(paymentMethods.label);
  return { openedAt: session.openedAt, byMethod: byMethod.map((m) => ({ name: m.name, total: Number(m.total) })) };
}

/** Gráficos: faturamento de 30 dias, movimento por dia/horário (60 dias) e ranking de barbeiros (mês). */
export async function dashboardCharts(orgId: string) {
  const db = await getDb();
  const today = todayISO();
  const from = addDaysISO(today, -29);
  const monthFirst = `${today.slice(0, 7)}-01`;
  const tz = "America/Sao_Paulo";
  const [items, club, heat, ranking, ratings] = await Promise.all([
    db
      .select({
        day: sql<string>`to_char(${orders.closedAt} at time zone ${tz}, 'YYYY-MM-DD')`,
        services: sql<number>`coalesce(sum(case when ${orderItems.itemType} = 'service' then ${orderItems.totalCents} else 0 end), 0)::int`,
        products: sql<number>`coalesce(sum(case when ${orderItems.itemType} = 'product' then ${orderItems.totalCents} else 0 end), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(eq(orders.organizationId, orgId), eq(orders.status, "closed"), gte(orders.closedAt, dayStart(from))))
      .groupBy(sql`1`),
    db
      .select({ day: sql<string>`to_char(${subscriptionCharges.paidAt} at time zone ${tz}, 'YYYY-MM-DD')`, total: sql<number>`sum(${subscriptionCharges.amountCents})::int` })
      .from(subscriptionCharges)
      .where(and(eq(subscriptionCharges.organizationId, orgId), eq(subscriptionCharges.status, "paid"), gte(subscriptionCharges.paidAt, dayStart(from))))
      .groupBy(sql`1`),
    db
      .select({
        wd: sql<number>`extract(dow from ${appointments.startsAt} at time zone ${tz})::int`,
        hour: sql<number>`extract(hour from ${appointments.startsAt} at time zone ${tz})::int`,
        n: sql<number>`count(*)::int`,
      })
      .from(appointments)
      .where(and(eq(appointments.organizationId, orgId), inArray(appointments.status, ["completed", ...ACTIVE]), gte(appointments.startsAt, dayStart(addDaysISO(today, -59)))))
      .groupBy(sql`1`, sql`2`),
    db
      .select({
        staffId: orderItems.staffMemberId,
        name: staffMembers.fullName,
        revenue: sql<number>`coalesce(sum(${orderItems.totalCents}), 0)::int`,
        visits: sql<number>`count(distinct ${orders.id})::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .innerJoin(staffMembers, eq(staffMembers.id, orderItems.staffMemberId))
      .where(and(eq(orders.organizationId, orgId), eq(orders.status, "closed"), gte(orders.closedAt, dayStart(monthFirst))))
      .groupBy(orderItems.staffMemberId, staffMembers.fullName),
    db
      .select({ staffId: reviews.staffMemberId, avg: sql<number>`avg(${reviews.rating})::float` })
      .from(reviews)
      .where(and(eq(reviews.organizationId, orgId), gte(reviews.createdAt, dayStart(monthFirst))))
      .groupBy(reviews.staffMemberId),
  ]);

  const revenue30 = Array.from({ length: 30 }, (_, i) => {
    const d = addDaysISO(from, i);
    const it = items.find((x) => x.day === d);
    return {
      dia: `${d.slice(8)}/${d.slice(5, 7)}`,
      Serviços: Number(it?.services ?? 0),
      Produtos: Number(it?.products ?? 0),
      Clube: Number(club.find((c) => c.day === d)?.total ?? 0),
    };
  });
  return {
    revenue30,
    heat: heat.map((h) => ({ wd: Number(h.wd), hour: Number(h.hour), n: Number(h.n) })),
    ranking: ranking
      .map((r) => ({
        name: r.name,
        revenue: Number(r.revenue),
        visits: Number(r.visits),
        ticket: r.visits ? Math.round(Number(r.revenue) / Number(r.visits)) : 0,
        rating: ratings.find((x) => x.staffId === r.staffId)?.avg ?? null,
      }))
      .sort((a, b) => b.revenue - a.revenue),
  };
}

/** Fila de chegada e comandas abertas (recepção). */
export async function deskCounters(orgId: string) {
  const db = await getDb();
  const [[queue], [open]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(walkInQueue).where(and(eq(walkInQueue.organizationId, orgId), eq(walkInQueue.status, "waiting"))),
    db
      .select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int` })
      .from(orders)
      .where(and(eq(orders.organizationId, orgId), eq(orders.status, "open"))),
  ]);
  return { queue: Number(queue.n), openOrders: Number(open.n), openTotal: Number(open.total) };
}

/** "Meu dia" do barbeiro: ficha do próximo cliente e números do dia/mês. */
export async function barberDay(ctx: AppContext) {
  const db = await getDb();
  const orgId = ctx.organization.id;
  const staffId = ctx.staffMember?.id;
  if (!staffId) return null;
  const today = todayISO();
  const monthFirst = `${today.slice(0, 7)}-01`;
  const appts = await todayAppointments(orgId, staffId);
  const now = Date.now();
  const next =
    appts.find((a) => a.status === "in_progress") ??
    appts.find((a) => ["arrived", "confirmed", "scheduled"].includes(a.status) && a.endsAt.getTime() > now);

  const [commDay, commMonth, rating, card] = await Promise.all([
    db
      .select({ total: sql<number>`coalesce(sum(${commissionEntries.amountCents}), 0)::int` })
      .from(commissionEntries)
      .where(and(eq(commissionEntries.staffMemberId, staffId), ne(commissionEntries.status, "reversed"), gte(commissionEntries.occurredAt, dayStart(today)))),
    db
      .select({ total: sql<number>`coalesce(sum(${commissionEntries.amountCents}), 0)::int` })
      .from(commissionEntries)
      .where(and(eq(commissionEntries.staffMemberId, staffId), ne(commissionEntries.status, "reversed"), gte(commissionEntries.occurredAt, dayStart(monthFirst)))),
    db
      .select({ avg: sql<number | null>`avg(${reviews.rating})::float`, n: sql<number>`count(*)::int` })
      .from(reviews)
      .where(and(eq(reviews.staffMemberId, staffId), gte(reviews.createdAt, new Date(Date.now() - 90 * 86_400_000)))),
    next ? clientCard(orgId, next.clientId) : Promise.resolve(null),
  ]);

  // Comissão estimada do dia: o que já foi lançado + 0 para o que ainda vai acontecer (não estimamos sem a comanda).
  return {
    appointments: appts,
    next: next ? { ...next, card } : null,
    numbers: {
      done: appts.filter((a) => a.status === "completed").length,
      total: appts.filter((a) => a.status !== "no_show").length,
      commissionToday: Number(commDay[0].total),
      commissionMonth: Number(commMonth[0].total),
      rating: rating[0].avg ? Number(rating[0].avg) : null,
      ratingCount: Number(rating[0].n),
    },
  };
}

/** Ficha resumida do cliente para o barbeiro. */
async function clientCard(orgId: string, clientId: string) {
  const db = await getDb();
  const [[prefs], [photo], history, [sub], [client]] = await Promise.all([
    db.select().from(clientPreferences).where(eq(clientPreferences.clientId, clientId)),
    db.select().from(clientPhotos).where(eq(clientPhotos.clientId, clientId)).orderBy(desc(clientPhotos.createdAt)).limit(1),
    db
      .select({ startsAt: appointments.startsAt, staffName: staffMembers.fullName, id: appointments.id })
      .from(appointments)
      .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
      .where(and(eq(appointments.clientId, clientId), eq(appointments.status, "completed")))
      .orderBy(desc(appointments.startsAt))
      .limit(3),
    db
      .select({ id: clientSubscriptions.id })
      .from(clientSubscriptions)
      .where(and(eq(clientSubscriptions.clientId, clientId), inArray(clientSubscriptions.status, ["active", "past_due"])))
      .limit(1),
    db.select({ notes: clients.notes, visits: clients.visitsCount }).from(clients).where(and(eq(clients.id, clientId), eq(clients.organizationId, orgId))),
  ]);
  const svc = history.length
    ? await db
        .select({ appointmentId: appointmentServices.appointmentId, name: services.name })
        .from(appointmentServices)
        .innerJoin(services, eq(services.id, appointmentServices.serviceId))
        .where(inArray(appointmentServices.appointmentId, history.map((h) => h.id)))
    : [];
  return {
    hair: prefs?.hair ?? {},
    beard: prefs?.beard ?? {},
    sensitivities: prefs?.sensitivities ?? null,
    prefNotes: prefs?.notes ?? null,
    notes: client?.notes ?? null,
    visits: client?.visits ?? 0,
    photoUrl: photo ? `${FILES_URL_PREFIX}${photo.storagePath}` : null,
    subscriber: !!sub,
    history: history.map((h) => ({
      date: h.startsAt,
      staffName: h.staffName,
      services: svc
        .filter((s) => s.appointmentId === h.id)
        .map((s) => s.name)
        .join(" + "),
    })),
  };
}
