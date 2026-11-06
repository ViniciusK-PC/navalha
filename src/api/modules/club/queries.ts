import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import type { AppContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import {
  clients,
  clientSubscriptions,
  paymentMethods,
  services,
  staffMembers,
  subscriptionCharges,
  subscriptionPlans,
  subscriptionPlanServices,
  subscriptionPlanStaff,
  subscriptionRequests,
  subscriptionUsages,
} from "@/api/db/schema";
import { canSeeClientContact } from "@/shared/permissions";
import { todayISO } from "@/shared/time";

export async function getClubData(ctx: AppContext) {
  const db = await getDb();
  const orgId = ctx.organization.id;
  const showPhone = canSeeClientContact(ctx.role, ctx.settings);
  const today = todayISO();
  const since30 = new Date(Date.now() - 30 * 86_400_000);

  const [plans, planServices, planStaff, subs, charges, requests, svc, barbers, methods, usages30, paid30] = await Promise.all([
    db.select().from(subscriptionPlans).where(eq(subscriptionPlans.organizationId, orgId)).orderBy(asc(subscriptionPlans.priceCents)),
    db
      .select({ planId: subscriptionPlanServices.planId, serviceId: subscriptionPlanServices.serviceId, quantity: subscriptionPlanServices.quantityPerCycle, name: services.name })
      .from(subscriptionPlanServices)
      .innerJoin(services, eq(services.id, subscriptionPlanServices.serviceId))
      .where(eq(services.organizationId, orgId)),
    db
      .select({ planId: subscriptionPlanStaff.planId, staffMemberId: subscriptionPlanStaff.staffMemberId })
      .from(subscriptionPlanStaff)
      .innerJoin(staffMembers, eq(staffMembers.id, subscriptionPlanStaff.staffMemberId))
      .where(eq(staffMembers.organizationId, orgId)),
    db
      .select({ sub: clientSubscriptions, clientName: clients.fullName, clientPhone: clients.phoneWhatsapp, planName: subscriptionPlans.name })
      .from(clientSubscriptions)
      .innerJoin(clients, eq(clients.id, clientSubscriptions.clientId))
      .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, clientSubscriptions.planId))
      .where(eq(clientSubscriptions.organizationId, orgId))
      .orderBy(asc(clients.fullName)),
    db
      .select({ charge: subscriptionCharges, clientName: clients.fullName, clientPhone: clients.phoneWhatsapp, planName: subscriptionPlans.name, clientId: clients.id })
      .from(subscriptionCharges)
      .innerJoin(clientSubscriptions, eq(clientSubscriptions.id, subscriptionCharges.clientSubscriptionId))
      .innerJoin(clients, eq(clients.id, clientSubscriptions.clientId))
      .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, clientSubscriptions.planId))
      .where(eq(subscriptionCharges.organizationId, orgId))
      .orderBy(desc(subscriptionCharges.dueDate))
      .limit(300),
    db
      .select({ request: subscriptionRequests, planName: subscriptionPlans.name })
      .from(subscriptionRequests)
      .leftJoin(subscriptionPlans, eq(subscriptionPlans.id, subscriptionRequests.planId))
      .where(and(eq(subscriptionRequests.organizationId, orgId), eq(subscriptionRequests.status, "pending")))
      .orderBy(desc(subscriptionRequests.createdAt)),
    db
      .select({ id: services.id, name: services.name, priceCents: services.priceCents })
      .from(services)
      .where(and(eq(services.organizationId, orgId), eq(services.isActive, true), isNull(services.deletedAt)))
      .orderBy(asc(services.sortOrder)),
    db
      .select({ id: staffMembers.id, fullName: staffMembers.fullName })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isBarber, true), eq(staffMembers.isActive, true), isNull(staffMembers.deletedAt))),
    db.select({ id: paymentMethods.id, label: paymentMethods.label, kind: paymentMethods.kind }).from(paymentMethods).where(and(eq(paymentMethods.organizationId, orgId), eq(paymentMethods.isActive, true))).orderBy(asc(paymentMethods.sortOrder)),
    db
      .select({ value: sql<number>`coalesce(sum(${services.priceCents}), 0)::int`, n: count() })
      .from(subscriptionUsages)
      .innerJoin(services, eq(services.id, subscriptionUsages.serviceId))
      .where(and(eq(subscriptionUsages.organizationId, orgId), gte(subscriptionUsages.usedAt, since30))),
    db
      .select({ total: sql<number>`coalesce(sum(${subscriptionCharges.amountCents}), 0)::int` })
      .from(subscriptionCharges)
      .where(and(eq(subscriptionCharges.organizationId, orgId), eq(subscriptionCharges.status, "paid"), gte(subscriptionCharges.paidAt, since30))),
  ]);

  // Usos no ciclo atual de cada assinatura
  const activeIds = subs.filter((s) => s.sub.status !== "cancelled").map((s) => s.sub.id);
  const cycleUses = activeIds.length
    ? await db
        .select({ subId: subscriptionUsages.clientSubscriptionId, usedAt: subscriptionUsages.usedAt })
        .from(subscriptionUsages)
        .where(inArray(subscriptionUsages.clientSubscriptionId, activeIds))
    : [];

  const active = subs.filter((s) => ["active", "past_due"].includes(s.sub.status));
  const cancelled30 = subs.filter((s) => s.sub.cancelledAt && s.sub.cancelledAt >= since30).length;
  const mrr = active.reduce((n, s) => n + s.sub.priceCents, 0);

  return {
    plans: plans.map((p) => ({
      ...p,
      services: planServices.filter((s) => s.planId === p.id).map((s) => ({ serviceId: s.serviceId, name: s.name, quantity: s.quantity })),
      staffIds: planStaff.filter((s) => s.planId === p.id).map((s) => s.staffMemberId),
      subscribers: subs.filter((s) => s.sub.planId === p.id && s.sub.status !== "cancelled").length,
    })),
    subscribers: subs.map((s) => {
      const open = charges.find((c) => c.charge.clientSubscriptionId === s.sub.id && c.charge.status === "pending");
      return {
        id: s.sub.id,
        clientId: s.sub.clientId,
        clientName: s.clientName,
        clientPhone: showPhone ? s.clientPhone : null,
        planId: s.sub.planId,
        planName: s.planName,
        status: s.sub.status,
        priceCents: s.sub.priceCents,
        dueDay: s.sub.dueDay,
        startedAt: s.sub.startedAt,
        periodStart: s.sub.currentPeriodStart,
        periodEnd: s.sub.currentPeriodEnd,
        pausedUntil: s.sub.pausedUntil,
        usesInCycle: cycleUses.filter((u) => u.subId === s.sub.id && u.usedAt.toISOString().slice(0, 10) >= s.sub.currentPeriodStart).length,
        openCharge: open ? { id: open.charge.id, dueDate: open.charge.dueDate, amountCents: open.charge.amountCents } : null,
      };
    }),
    charges: charges.map((c) => ({
      id: c.charge.id,
      clientId: c.clientId,
      clientName: c.clientName,
      clientPhone: showPhone ? c.clientPhone : null,
      planName: c.planName,
      periodStart: c.charge.periodStart,
      periodEnd: c.charge.periodEnd,
      dueDate: c.charge.dueDate,
      amountCents: c.charge.amountCents,
      status: c.charge.status === "pending" && c.charge.dueDate < today ? "overdue" : c.charge.status,
      paidAt: c.charge.paidAt,
    })),
    requests: requests.map((r) => ({
      id: r.request.id,
      name: r.request.name,
      phone: showPhone ? r.request.phoneWhatsapp : null,
      planName: r.planName,
      createdAt: r.request.createdAt,
    })),
    services: svc,
    barbers,
    methods,
    metrics: {
      activeCount: active.length,
      mrrCents: mrr,
      churnPercent: active.length + cancelled30 > 0 ? Math.round((cancelled30 / (active.length + cancelled30)) * 100) : 0,
      avgUses: active.length ? Math.round((cycleUses.length / active.length) * 10) / 10 : 0,
      revenue30Cents: Number(paid30[0]?.total ?? 0),
      servicesValue30Cents: Number(usages30[0]?.value ?? 0),
      uses30: Number(usages30[0]?.n ?? 0),
      overdueCount: subs.filter((s) => s.sub.status === "past_due" || s.sub.status === "suspended").length,
    },
    pix:
      ctx.settings.pixKey && ctx.settings.pixKeyType
        ? { key: ctx.settings.pixKey, keyType: ctx.settings.pixKeyType, name: ctx.settings.pixBeneficiaryName ?? ctx.organization.name, city: ctx.settings.pixCity ?? "BRASIL" }
        : null,
  };
}

export type ClubData = Awaited<ReturnType<typeof getClubData>>;
