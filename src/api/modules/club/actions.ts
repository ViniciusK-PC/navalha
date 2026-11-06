import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb, type Tx } from "@/api/db";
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
} from "@/api/db/schema";
import { parseCurrencyToCents } from "@/shared/format";
import { todayISO } from "@/shared/time";
import { periodEndFor } from "@/api/modules/club/periods";
import { planSchema, subscriptionSchema, type PlanInput, type SubscriptionInput } from "@/shared/schemas/club";
import { syncOrganizationSubscriptions, syncSubscription } from "@/api/modules/club/server";

async function ownSubscription(tx: Tx, orgId: string, id: string) {
  const [s] = await tx
    .select()
    .from(clientSubscriptions)
    .where(and(eq(clientSubscriptions.id, id), eq(clientSubscriptions.organizationId, orgId)));
  if (!s) throw new ActionError("Assinatura não encontrada.");
  return s;
}

export async function savePlan(input: PlanInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.manage");
    const data = parseInput(planSchema, input);
    const orgId = ctx.organization.id;
    const priceCents = parseCurrencyToCents(data.price);
    if (priceCents <= 0) throw new ActionError("Informe o preço mensal.", { price: "Informe o preço mensal." });
    const db = await getDb();
    const id = await db.transaction(async (tx) => {
      const enabled = data.services.filter((s) => s.enabled);
      const validSvc = await tx
        .select({ id: services.id })
        .from(services)
        .where(and(eq(services.organizationId, orgId), inArray(services.id, enabled.map((s) => s.serviceId))));
      if (validSvc.length !== enabled.length) throw new ActionError("Serviço inválido no plano.");
      const values = {
        name: data.name,
        description: data.description || null,
        priceCents,
        minDaysBetweenUses: data.minDaysBetweenUses,
        allowedWeekdays: data.allowedWeekdays.length && data.allowedWeekdays.length < 7 ? data.allowedWeekdays : null,
        isActive: data.isActive,
        showPublic: data.showPublic,
      };
      let planId: string;
      if (data.id) {
        const [u] = await tx
          .update(subscriptionPlans)
          .set(values)
          .where(and(eq(subscriptionPlans.id, data.id), eq(subscriptionPlans.organizationId, orgId)))
          .returning({ id: subscriptionPlans.id });
        if (!u) throw new ActionError("Plano não encontrado.");
        planId = u.id;
      } else {
        const [c] = await tx.insert(subscriptionPlans).values({ ...values, organizationId: orgId }).returning({ id: subscriptionPlans.id });
        planId = c.id;
      }
      await tx.delete(subscriptionPlanServices).where(eq(subscriptionPlanServices.planId, planId));
      await tx.insert(subscriptionPlanServices).values(
        enabled.map((s) => ({ planId, serviceId: s.serviceId, quantityPerCycle: s.quantity === "" || s.quantity === undefined ? null : s.quantity })),
      );
      await tx.delete(subscriptionPlanStaff).where(eq(subscriptionPlanStaff.planId, planId));
      if (data.staffIds.length) {
        const validStaff = await tx
          .select({ id: staffMembers.id })
          .from(staffMembers)
          .where(and(eq(staffMembers.organizationId, orgId), inArray(staffMembers.id, data.staffIds)));
        if (validStaff.length) await tx.insert(subscriptionPlanStaff).values(validStaff.map((s) => ({ planId, staffMemberId: s.id })));
      }
      return planId;
    });
    return { id };
  }, input.id ? "Plano atualizado." : "Plano criado.");
}

export async function deletePlan(id: string): Promise<ActionResult<{ deactivated: boolean }>> {
  const result = await runAction(async () => {
    const ctx = await requireActionContext("club.manage");
    const db = await getDb();
    return db.transaction(async (tx) => {
      const [{ n }] = await tx.select({ n: count() }).from(clientSubscriptions).where(eq(clientSubscriptions.planId, id));
      if (n > 0) {
        await tx.update(subscriptionPlans).set({ isActive: false, showPublic: false }).where(and(eq(subscriptionPlans.id, id), eq(subscriptionPlans.organizationId, ctx.organization.id)));
        return { deactivated: true };
      }
      await tx.delete(subscriptionPlans).where(and(eq(subscriptionPlans.id, id), eq(subscriptionPlans.organizationId, ctx.organization.id)));
      return { deactivated: false };
    });
  });
  if (result.ok) result.message = result.data.deactivated ? "O plano tem assinantes: foi desativado em vez de excluído." : "Plano excluído.";
  return result;
}

export async function createSubscription(input: SubscriptionInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.sell");
    const data = parseInput(subscriptionSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    const id = await db.transaction(async (tx) => {
      const [client] = await tx.select({ id: clients.id }).from(clients).where(and(eq(clients.id, data.clientId), eq(clients.organizationId, orgId), isNull(clients.deletedAt)));
      if (!client) throw new ActionError("Cliente não encontrado.");
      const [plan] = await tx.select().from(subscriptionPlans).where(and(eq(subscriptionPlans.id, data.planId), eq(subscriptionPlans.organizationId, orgId)));
      if (!plan || !plan.isActive) throw new ActionError("Plano indisponível.");
      const [existing] = await tx
        .select({ id: clientSubscriptions.id })
        .from(clientSubscriptions)
        .where(and(eq(clientSubscriptions.clientId, client.id), inArray(clientSubscriptions.status, ["active", "past_due", "suspended", "paused"])));
      if (existing) throw new ActionError("Este cliente já tem uma assinatura ativa. Troque o plano em vez de criar outra.");
      const priceCents = data.price ? parseCurrencyToCents(data.price) || plan.priceCents : plan.priceCents;
      const [sub] = await tx
        .insert(clientSubscriptions)
        .values({
          organizationId: orgId,
          clientId: client.id,
          planId: plan.id,
          priceCents,
          dueDay: data.dueDay,
          startedAt: data.startDate,
          currentPeriodStart: data.startDate,
          currentPeriodEnd: periodEndFor(data.startDate),
        })
        .returning();
      await syncSubscription(tx, sub, ctx.settings.clubToleranceDays);
      await audit(tx, { organizationId: orgId, actorId: ctx.user.id, entityType: "subscription", entityId: sub.id, action: "created", metadata: { plan: plan.name } });
      return sub.id;
    });
    return { id };
  }, "Assinatura criada. A primeira cobrança já está gerada.");
}

export async function registerChargePayment(chargeId: string, paymentMethodId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.sell");
    const orgId = ctx.organization.id;
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [charge] = await tx.select().from(subscriptionCharges).where(and(eq(subscriptionCharges.id, chargeId), eq(subscriptionCharges.organizationId, orgId)));
      if (!charge) throw new ActionError("Cobrança não encontrada.");
      if (charge.status !== "pending") throw new ActionError("Esta cobrança já foi paga ou cancelada.");
      const [method] = await tx.select({ id: paymentMethods.id }).from(paymentMethods).where(and(eq(paymentMethods.id, paymentMethodId), eq(paymentMethods.organizationId, orgId)));
      if (!method) throw new ActionError("Forma de pagamento inválida.");
      await tx.update(subscriptionCharges).set({ status: "paid", paidAt: new Date(), paymentMethodId }).where(eq(subscriptionCharges.id, charge.id));
      const sub = await ownSubscription(tx, orgId, charge.clientSubscriptionId);
      await syncSubscription(tx, sub, ctx.settings.clubToleranceDays);
      await audit(tx, { organizationId: orgId, actorId: ctx.user.id, entityType: "subscription_charge", entityId: charge.id, action: "paid", metadata: { amount: charge.amountCents } });
    });
    return undefined;
  }, "Pagamento registrado. Benefícios do clube liberados.");
}

export async function cancelCharge(chargeId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.manage");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [charge] = await tx.select().from(subscriptionCharges).where(and(eq(subscriptionCharges.id, chargeId), eq(subscriptionCharges.organizationId, ctx.organization.id)));
      if (!charge || charge.status !== "pending") throw new ActionError("Só é possível cancelar cobranças pendentes.");
      await tx.update(subscriptionCharges).set({ status: "cancelled" }).where(eq(subscriptionCharges.id, charge.id));
      const sub = await ownSubscription(tx, ctx.organization.id, charge.clientSubscriptionId);
      await syncSubscription(tx, sub, ctx.settings.clubToleranceDays);
    });
    return undefined;
  }, "Cobrança cancelada.");
}

export async function pauseSubscription(id: string, until: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.manage");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until <= todayISO()) throw new ActionError("Escolha uma data futura para retomar.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const sub = await ownSubscription(tx, ctx.organization.id, id);
      if (sub.status === "cancelled") throw new ActionError("A assinatura está cancelada.");
      await tx.update(clientSubscriptions).set({ status: "paused", pausedUntil: until }).where(eq(clientSubscriptions.id, id));
    });
    return undefined;
  }, "Assinatura pausada.");
}

export async function resumeSubscription(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.manage");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const sub = await ownSubscription(tx, ctx.organization.id, id);
      if (sub.status !== "paused") throw new ActionError("A assinatura não está pausada.");
      const start = todayISO();
      const [updated] = await tx
        .update(clientSubscriptions)
        .set({ status: "active", pausedUntil: null, currentPeriodStart: start, currentPeriodEnd: periodEndFor(start) })
        .where(eq(clientSubscriptions.id, id))
        .returning();
      await syncSubscription(tx, updated, ctx.settings.clubToleranceDays);
    });
    return undefined;
  }, "Assinatura retomada.");
}

export async function cancelSubscription(id: string, reason: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.manage");
    if (!reason.trim()) throw new ActionError("Informe o motivo do cancelamento.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const sub = await ownSubscription(tx, ctx.organization.id, id);
      if (sub.status === "cancelled") throw new ActionError("A assinatura já está cancelada.");
      await tx.update(clientSubscriptions).set({ status: "cancelled", cancelledAt: new Date(), cancelReason: reason.trim() }).where(eq(clientSubscriptions.id, id));
      // Cobranças futuras pendentes deixam de valer.
      await tx
        .update(subscriptionCharges)
        .set({ status: "cancelled" })
        .where(and(eq(subscriptionCharges.clientSubscriptionId, id), eq(subscriptionCharges.status, "pending")));
      await audit(tx, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "subscription", entityId: id, action: "cancelled", metadata: { reason } });
    });
    return undefined;
  }, "Assinatura cancelada.");
}

export async function changeSubscriptionPlan(id: string, planId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.manage");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const sub = await ownSubscription(tx, ctx.organization.id, id);
      const [plan] = await tx.select().from(subscriptionPlans).where(and(eq(subscriptionPlans.id, planId), eq(subscriptionPlans.organizationId, ctx.organization.id)));
      if (!plan || !plan.isActive) throw new ActionError("Plano indisponível.");
      if (sub.status === "cancelled") throw new ActionError("A assinatura está cancelada.");
      // O novo valor vale a partir do próximo ciclo; a cobrança atual não muda.
      await tx.update(clientSubscriptions).set({ planId: plan.id, priceCents: plan.priceCents }).where(eq(clientSubscriptions.id, id));
      await audit(tx, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "subscription", entityId: id, action: "plan_changed", metadata: { plan: plan.name } });
    });
    return undefined;
  }, "Plano alterado. O novo valor vale a partir do próximo ciclo.");
}

export async function generateCharges(): Promise<ActionResult<{ synced: number }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.sell");
    const db = await getDb();
    const synced = await db.transaction((tx) => syncOrganizationSubscriptions(tx, ctx.organization.id));
    return { synced };
  }, "Cobranças atualizadas.");
}

export async function handleSubscriptionRequest(id: string, status: "handled" | "dismissed"): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("club.sell");
    const db = await getDb();
    await db
      .update(subscriptionRequests)
      .set({ status })
      .where(and(eq(subscriptionRequests.id, id), eq(subscriptionRequests.organizationId, ctx.organization.id)));
    return undefined;
  }, status === "handled" ? "Pedido marcado como atendido." : "Pedido descartado.");
}
