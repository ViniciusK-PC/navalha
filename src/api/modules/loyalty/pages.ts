import { and, asc, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { clients, loyaltyCards, loyaltyTransactions, messageTemplates, services } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { getBaseUrl } from "@/api/lib/url";
import { canSeeClientContact } from "@/shared/permissions";

/** Tela de fidelidade: cartões com selos, resgates/expirações recentes e o modelo de mensagem. */
export async function getLoyaltyPage() {
  const ctx = await requireActionContext("loyalty.view", { read: true });
  const db = await getDb();
  const orgId = ctx.organization.id;
  const [cards, history, svc, [template]] = await Promise.all([
    db
      .select({ card: loyaltyCards, clientName: clients.fullName, phone: clients.phoneWhatsapp })
      .from(loyaltyCards)
      .innerJoin(clients, eq(clients.id, loyaltyCards.clientId))
      .where(and(eq(loyaltyCards.organizationId, orgId), isNull(clients.deletedAt), gt(loyaltyCards.stamps, -1)))
      .orderBy(desc(loyaltyCards.rewardsAvailable), desc(loyaltyCards.stamps))
      .limit(200),
    db
      .select({ tx: loyaltyTransactions, clientName: clients.fullName })
      .from(loyaltyTransactions)
      .innerJoin(clients, eq(clients.id, loyaltyTransactions.clientId))
      .where(and(eq(loyaltyTransactions.organizationId, orgId), inArray(loyaltyTransactions.type, ["redeem", "expire"])))
      .orderBy(desc(loyaltyTransactions.createdAt))
      .limit(100),
    db
      .select({ id: services.id, name: services.name })
      .from(services)
      .where(and(eq(services.organizationId, orgId), eq(services.isActive, true), isNull(services.deletedAt)))
      .orderBy(asc(services.sortOrder)),
    db
      .select({ body: messageTemplates.body })
      .from(messageTemplates)
      .where(and(eq(messageTemplates.organizationId, orgId), eq(messageTemplates.key, "loyalty"), eq(messageTemplates.isActive, true))),
  ]);
  const showPhone = canSeeClientContact(ctx.role, ctx.settings);

  return {
    services: svc,
    cards: cards
      .filter((c) => c.card.stamps > 0 || c.card.rewardsAvailable > 0)
      .map((c) => ({ clientId: c.card.clientId, clientName: c.clientName, phone: showPhone ? c.phone : null, stamps: c.card.stamps, rewards: c.card.rewardsAvailable })),
    history: history.map((h) => ({ id: h.tx.id, clientName: h.clientName, createdAt: h.tx.createdAt, type: h.tx.type, stamps: h.tx.stamps })),
    template: template?.body ?? null,
    bookingUrl: `${await getBaseUrl()}/b/${ctx.organization.slug}`,
  };
}
