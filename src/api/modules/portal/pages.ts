import { eq } from "drizzle-orm";
import { getDb } from "@/api/db";
import { appointments, clients, organizations, services } from "@/api/db/schema";
import { ActionError } from "@/api/lib/actions";
import { verifySignedId } from "@/api/lib/signing";
import { getPublicBookingPage } from "@/api/modules/booking/queries";
import { getPortalContext } from "@/api/modules/portal/context";
import { portalHistory, portalHome, portalLoyalty, portalSubscription, publicPlans } from "@/api/modules/portal/queries";

/** Cliente logado (inclui a prévia do administrador, que é só leitura). */
async function portalReadContext() {
  const ctx = await getPortalContext();
  if (!ctx) throw new ActionError("Sua sessão expirou. Entre novamente.", undefined, 401);
  return ctx;
}

/** Página "Criar minha conta" (/cliente/criar-conta?t=<token>). Retorna null se o link não vale. */
export async function getCreateAccountPage(token: string) {
  const id = verifySignedId("manage", token);
  if (!id) return null;
  const db = await getDb();
  const [row] = await db
    .select({ client: clients, org: organizations })
    .from(appointments)
    .innerJoin(clients, eq(clients.id, appointments.clientId))
    .innerJoin(organizations, eq(organizations.id, appointments.organizationId))
    .where(eq(appointments.id, id));
  if (!row || row.client.deletedAt) return null;
  return {
    accentColor: row.org.accentColor,
    organizationName: row.org.name,
    clientFirstName: row.client.fullName.split(" ")[0],
    hasAccount: !!row.client.userId,
  };
}

/** Início do portal: próximos horários, "agendar de novo", cartão fidelidade e mensalidade em aberto. */
export async function getPortalHomePage() {
  const ctx = await portalReadContext();
  const [home, sub] = await Promise.all([portalHome(ctx), portalSubscription(ctx)]);
  return { home, sub };
}

/** Assinatura do cliente (ou os planos disponíveis, se ele ainda não assina). */
export async function getPortalSubscriptionPage() {
  const ctx = await portalReadContext();
  const [sub, plans] = await Promise.all([portalSubscription(ctx), publicPlans(ctx.organization.id)]);
  return { sub, plans };
}

/** Cartão fidelidade do cliente, com o nome do serviço-recompensa (se houver). */
export async function getPortalLoyaltyPage() {
  const ctx = await portalReadContext();
  const s = ctx.settings;
  const data = await portalLoyalty(ctx);
  let rewardServiceName: string | null = null;
  if (s.loyaltyRewardType === "free_service" && s.loyaltyRewardServiceId) {
    const db = await getDb();
    const [svc] = await db.select({ name: services.name }).from(services).where(eq(services.id, s.loyaltyRewardServiceId));
    rewardServiceName = svc?.name ?? null;
  }
  return { ...data, rewardServiceName };
}

/** Histórico de visitas do cliente. */
export async function getPortalHistoryPage() {
  return portalHistory(await portalReadContext());
}

/** Dados públicos da barbearia para o cliente agendar de dentro do portal (null = agendamento desligado). */
export async function getPortalBookingPage() {
  const ctx = await portalReadContext();
  return getPublicBookingPage(ctx.organization.slug);
}
