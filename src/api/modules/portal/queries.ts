import "server-only";
import { FILES_URL_PREFIX } from "@/api/lib/uploads";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { getDb } from "@/api/db";
import {
  appointments,
  appointmentServices,
  clientPhotos,
  clientSubscriptions,
  loyaltyCards,
  loyaltyTransactions,
  orders,
  reviews,
  services,
  staffMembers,
  subscriptionCharges,
  subscriptionPlans,
  subscriptionPlanServices,
  subscriptionUsages,
} from "@/api/db/schema";
import { manageToken, reviewToken } from "@/api/modules/scheduling/server";
import { zonedDateTime } from "@/shared/time";
import type { PortalContext } from "@/api/modules/portal/context";

async function servicesOf(ids: string[]) {
  if (!ids.length) return [];
  const db = await getDb();
  return db
    .select({ appointmentId: appointmentServices.appointmentId, serviceId: services.id, name: services.name })
    .from(appointmentServices)
    .innerJoin(services, eq(services.id, appointmentServices.serviceId))
    .where(inArray(appointmentServices.appointmentId, ids))
    .orderBy(asc(appointmentServices.sortOrder));
}

export async function portalHome(ctx: PortalContext) {
  const db = await getDb();
  const clientId = ctx.client.id;
  const [upcoming, [last], [card], photos] = await Promise.all([
    db
      .select({ appt: appointments, staffName: staffMembers.fullName, staffNick: staffMembers.nickname })
      .from(appointments)
      .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
      .where(and(eq(appointments.clientId, clientId), gte(appointments.startsAt, new Date(Date.now() - 60 * 60_000)), inArray(appointments.status, ["scheduled", "confirmed", "arrived", "in_progress"])))
      .orderBy(asc(appointments.startsAt))
      .limit(3),
    db
      .select({ appt: appointments, staffActive: staffMembers.isActive })
      .from(appointments)
      .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
      .where(and(eq(appointments.clientId, clientId), eq(appointments.status, "completed")))
      .orderBy(desc(appointments.startsAt))
      .limit(1),
    db.select().from(loyaltyCards).where(eq(loyaltyCards.clientId, clientId)),
    db.select().from(clientPhotos).where(eq(clientPhotos.clientId, clientId)).orderBy(desc(clientPhotos.createdAt)).limit(6),
  ]);
  const svc = await servicesOf([...upcoming.map((u) => u.appt.id), ...(last ? [last.appt.id] : [])]);
  return {
    upcoming: upcoming.map((u) => ({
      id: u.appt.id,
      startsAt: u.appt.startsAt,
      endsAt: u.appt.endsAt,
      status: u.appt.status,
      staffName: u.staffNick || u.staffName.split(" ")[0],
      services: svc.filter((s) => s.appointmentId === u.appt.id).map((s) => s.name),
      token: manageToken(u.appt.id),
      canChange: u.appt.startsAt.getTime() - Date.now() >= ctx.settings.cancelDeadlineHours * 3_600_000,
    })),
    again: last
      ? {
          serviceIds: svc.filter((s) => s.appointmentId === last.appt.id).map((s) => s.serviceId),
          names: svc.filter((s) => s.appointmentId === last.appt.id).map((s) => s.name),
          staffId: last.staffActive ? last.appt.staffMemberId : null,
        }
      : null,
    card: card ? { stamps: card.stamps, rewards: card.rewardsAvailable } : { stamps: 0, rewards: 0 },
    photos: photos.map((p) => ({ id: p.id, url: `${FILES_URL_PREFIX}${p.storagePath}`, kind: p.kind, createdAt: p.createdAt })),
  };
}

/** Assinatura do clube do cliente: plano, usos no ciclo e cobrança em aberto. */
export async function portalSubscription(ctx: PortalContext) {
  const db = await getDb();
  const [row] = await db
    .select({ sub: clientSubscriptions, planName: subscriptionPlans.name, planDescription: subscriptionPlans.description })
    .from(clientSubscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, clientSubscriptions.planId))
    .where(and(eq(clientSubscriptions.clientId, ctx.client.id), inArray(clientSubscriptions.status, ["active", "past_due", "suspended", "paused"])))
    .orderBy(desc(clientSubscriptions.createdAt))
    .limit(1);
  if (!row) return null;
  const s = row.sub;
  const [included, uses, charges] = await Promise.all([
    db
      .select({ name: services.name, quantity: subscriptionPlanServices.quantityPerCycle, serviceId: services.id })
      .from(subscriptionPlanServices)
      .innerJoin(services, eq(services.id, subscriptionPlanServices.serviceId))
      .where(eq(subscriptionPlanServices.planId, s.planId)),
    db
      .select({ serviceId: subscriptionUsages.serviceId, n: sql<number>`count(*)::int` })
      .from(subscriptionUsages)
      .where(
        and(
          eq(subscriptionUsages.clientSubscriptionId, s.id),
          gte(subscriptionUsages.usedAt, zonedDateTime(s.currentPeriodStart, "00:00")),
          lt(subscriptionUsages.usedAt, zonedDateTime(s.currentPeriodEnd, "23:59")),
        ),
      )
      .groupBy(subscriptionUsages.serviceId),
    db.select().from(subscriptionCharges).where(eq(subscriptionCharges.clientSubscriptionId, s.id)).orderBy(desc(subscriptionCharges.periodStart)).limit(12),
  ]);
  return {
    id: s.id,
    status: s.status,
    planName: row.planName,
    planDescription: row.planDescription,
    priceCents: s.priceCents,
    periodStart: s.currentPeriodStart,
    periodEnd: s.currentPeriodEnd,
    pausedUntil: s.pausedUntil,
    included: included.map((i) => ({ name: i.name, quantity: i.quantity, used: Number(uses.find((u) => u.serviceId === i.serviceId)?.n ?? 0) })),
    charges: charges.map((c) => ({ id: c.id, periodStart: c.periodStart, periodEnd: c.periodEnd, dueDate: c.dueDate, amountCents: c.amountCents, status: c.status, paidAt: c.paidAt })),
  };
}

export async function publicPlans(organizationId: string) {
  const db = await getDb();
  const plans = await db
    .select()
    .from(subscriptionPlans)
    .where(and(eq(subscriptionPlans.organizationId, organizationId), eq(subscriptionPlans.isActive, true), eq(subscriptionPlans.showPublic, true)))
    .orderBy(asc(subscriptionPlans.priceCents));
  const svc = plans.length
    ? await db
        .select({ planId: subscriptionPlanServices.planId, name: services.name, quantity: subscriptionPlanServices.quantityPerCycle })
        .from(subscriptionPlanServices)
        .innerJoin(services, eq(services.id, subscriptionPlanServices.serviceId))
        .where(inArray(subscriptionPlanServices.planId, plans.map((p) => p.id)))
    : [];
  return plans.map((p) => ({ id: p.id, name: p.name, description: p.description, priceCents: p.priceCents, services: svc.filter((s) => s.planId === p.id) }));
}

/** Histórico de visitas com valor pago e link para avaliar (quando ainda não avaliou). */
export async function portalHistory(ctx: PortalContext) {
  const db = await getDb();
  const rows = await db
    .select({ appt: appointments, staffName: staffMembers.fullName, staffNick: staffMembers.nickname, total: orders.totalCents, reviewId: reviews.id, rating: reviews.rating })
    .from(appointments)
    .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
    .leftJoin(orders, and(eq(orders.appointmentId, appointments.id), eq(orders.status, "closed")))
    .leftJoin(reviews, eq(reviews.appointmentId, appointments.id))
    .where(and(eq(appointments.clientId, ctx.client.id), lt(appointments.startsAt, new Date()), inArray(appointments.status, ["completed", "no_show", "cancelled"])))
    .orderBy(desc(appointments.startsAt))
    .limit(100);
  const svc = await servicesOf(rows.map((r) => r.appt.id));
  return rows.map((r) => ({
    id: r.appt.id,
    startsAt: r.appt.startsAt,
    status: r.appt.status,
    staffName: r.staffNick || r.staffName.split(" ")[0],
    services: svc.filter((s) => s.appointmentId === r.appt.id).map((s) => s.name),
    totalCents: r.total,
    rating: r.rating,
    reviewUrl: r.appt.status === "completed" && !r.reviewId && r.appt.startsAt.getTime() > Date.now() - 30 * 86_400_000 ? `/avaliar/${reviewToken(r.appt.id)}` : null,
  }));
}

export async function portalLoyalty(ctx: PortalContext) {
  const db = await getDb();
  const [[card], history] = await Promise.all([
    db.select().from(loyaltyCards).where(eq(loyaltyCards.clientId, ctx.client.id)),
    db.select().from(loyaltyTransactions).where(eq(loyaltyTransactions.clientId, ctx.client.id)).orderBy(desc(loyaltyTransactions.createdAt)).limit(30),
  ]);
  return { stamps: card?.stamps ?? 0, rewards: card?.rewardsAvailable ?? 0, history: history.map((h) => ({ id: h.id, type: h.type, stamps: h.stamps, createdAt: h.createdAt })) };
}
