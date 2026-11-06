import { and, asc, count, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { closedDates, featureInterest, openingHours, paymentMethods, planChangeRequests, saasSubscriptions, staffMembers, users } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { getBaseUrl } from "@/api/lib/url";
import { hasDemoData } from "@/api/modules/demo/server";

/** Assinatura do Navalha (plano atual, teste grátis, barbeiros ativos e pedido de troca pendente). */
export async function getSubscriptionPage() {
  const ctx = await requireActionContext("settings.billing", { read: true });
  const orgId = ctx.organization.id;
  const db = await getDb();
  const [[sub], [staff], [pending]] = await Promise.all([
    db.select().from(saasSubscriptions).where(eq(saasSubscriptions.organizationId, orgId)),
    db
      .select({ n: count() })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isActive, true), eq(staffMembers.isBarber, true), isNull(staffMembers.deletedAt))),
    db
      .select({ plan: planChangeRequests.requestedPlan })
      .from(planChangeRequests)
      .where(and(eq(planChangeRequests.organizationId, orgId), eq(planChangeRequests.status, "pending"))),
  ]);
  return {
    plan: sub?.plan ?? "trial",
    status: sub?.status ?? "trialing",
    trialEndsAt: sub?.trialEndsAt ?? null,
    activeStaff: staff.n,
    pendingRequest: pending?.plan ?? null,
  };
}

/** Horário de funcionamento, datas fechadas e endereço público do site. */
export async function getOrganizationSettingsPage() {
  const ctx = await requireActionContext("settings.organization", { read: true });
  const db = await getDb();
  const orgId = ctx.organization.id;
  const [hours, closed] = await Promise.all([
    db.select().from(openingHours).where(eq(openingHours.organizationId, orgId)).orderBy(asc(openingHours.weekday), asc(openingHours.startTime)),
    db.select().from(closedDates).where(eq(closedDates.organizationId, orgId)).orderBy(asc(closedDates.date)),
  ]);
  return {
    origin: await getBaseUrl(),
    hours: hours.map((h) => ({ weekday: h.weekday, startTime: h.startTime, endTime: h.endTime })),
    closedDates: closed.map((c) => ({ id: c.id, date: c.date, reason: c.reason })),
  };
}

/** Dados e privacidade: existe demonstração para remover? */
export async function getDataPrivacyPage() {
  const ctx = await requireActionContext("settings.organization", { read: true });
  return { hasDemo: await hasDemoData(ctx.organization.id) };
}

/** Integrações em que a barbearia pediu para ser avisada. */
export async function getIntegrationsPage() {
  const ctx = await requireActionContext("settings.organization", { read: true });
  const db = await getDb();
  const rows = await db.select({ feature: featureInterest.feature }).from(featureInterest).where(eq(featureInterest.organizationId, ctx.organization.id));
  return { interested: rows.map((r) => r.feature) };
}

/** Preferências de notificação da pessoa logada. */
export async function getNotificationPrefsPage() {
  const ctx = await requireActionContext("profile.edit", { read: true });
  const db = await getDb();
  const [u] = await db.select({ prefs: users.notificationPrefs }).from(users).where(eq(users.id, ctx.user.id));
  return { prefs: u?.prefs ?? {} };
}

/** Formas de pagamento da barbearia. */
export async function getPaymentSettingsPage() {
  const ctx = await requireActionContext("settings.organization", { read: true });
  const db = await getDb();
  const methods = await db
    .select()
    .from(paymentMethods)
    .where(eq(paymentMethods.organizationId, ctx.organization.id))
    .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.createdAt));
  return { methods };
}
