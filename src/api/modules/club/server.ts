import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db, Tx } from "@/api/db";
import { clientSubscriptions, organizationSettings, subscriptionCharges } from "@/api/db/schema";
import { todayISO } from "@/shared/time";
import { addDaysISO, dueDateFor, periodEndFor, statusFromCharges } from "@/api/modules/club/periods";

type Sub = typeof clientSubscriptions.$inferSelect;

async function ensureCharge(tx: Db | Tx, sub: Sub, periodStart: string, periodEnd: string) {
  await tx
    .insert(subscriptionCharges)
    .values({
      organizationId: sub.organizationId,
      clientSubscriptionId: sub.id,
      periodStart,
      periodEnd,
      dueDate: dueDateFor(periodStart, sub.dueDay),
      amountCents: sub.priceCents,
      isDemo: sub.isDemo,
    })
    .onConflictDoNothing();
}

/**
 * Avança os ciclos vencidos, garante a cobrança de cada ciclo e recalcula a situação
 * (ativa, pendente ou suspensa após a tolerância). Idempotente: pode rodar várias vezes.
 */
export async function syncSubscription(tx: Db | Tx, sub: Sub, toleranceDays: number, today = todayISO()) {
  if (sub.status === "cancelled") return;
  let current = sub;

  if (current.status === "paused") {
    if (!current.pausedUntil || current.pausedUntil >= today) return;
    // Pausa terminou: retoma com um ciclo novo a partir do dia seguinte ao fim da pausa.
    const start = addDaysISO(current.pausedUntil, 1);
    [current] = await tx
      .update(clientSubscriptions)
      .set({ status: "active", pausedUntil: null, currentPeriodStart: start, currentPeriodEnd: periodEndFor(start) })
      .where(eq(clientSubscriptions.id, current.id))
      .returning();
  }

  await ensureCharge(tx, current, current.currentPeriodStart, current.currentPeriodEnd);
  let guard = 0;
  while (current.currentPeriodEnd < today && guard++ < 24) {
    const start = addDaysISO(current.currentPeriodEnd, 1);
    const end = periodEndFor(start);
    [current] = await tx
      .update(clientSubscriptions)
      .set({ currentPeriodStart: start, currentPeriodEnd: end })
      .where(eq(clientSubscriptions.id, current.id))
      .returning();
    await ensureCharge(tx, current, start, end);
  }

  const pending = await tx
    .select({ dueDate: subscriptionCharges.dueDate })
    .from(subscriptionCharges)
    .where(and(eq(subscriptionCharges.clientSubscriptionId, current.id), eq(subscriptionCharges.status, "pending")));
  const status = statusFromCharges(
    pending.map((p) => p.dueDate),
    today,
    toleranceDays,
  );
  if (status !== current.status) {
    await tx.update(clientSubscriptions).set({ status }).where(eq(clientSubscriptions.id, current.id));
  }
}

/** Sincroniza todas as assinaturas da barbearia (botão "Gerar cobranças" e rotina diária). */
export async function syncOrganizationSubscriptions(tx: Db | Tx, organizationId: string) {
  const [settings] = await tx
    .select({ tolerance: organizationSettings.clubToleranceDays })
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, organizationId));
  const subs = await tx
    .select()
    .from(clientSubscriptions)
    .where(
      and(
        eq(clientSubscriptions.organizationId, organizationId),
        inArray(clientSubscriptions.status, ["active", "past_due", "suspended", "paused"]),
      ),
    );
  for (const s of subs) await syncSubscription(tx, s, settings?.tolerance ?? 5);
  return subs.length;
}
