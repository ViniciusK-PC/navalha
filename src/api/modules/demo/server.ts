import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb, type Tx } from "@/api/db";
import {
  appointments,
  cashSessions,
  clients,
  clientSubscriptions,
  commissionEntries,
  commissionPayouts,
  expenses,
  loyaltyCards,
  loyaltyTransactions,
  messageLogs,
  notifications,
  orders,
  products,
  reviews,
  services,
  staffAdvances,
  staffMembers,
  stockMovements,
  subscriptionCharges,
  subscriptionPlans,
  subscriptionRequests,
  subscriptionUsages,
  waitlistEntries,
  walkInQueue,
} from "@/api/db/schema";

/** Existe algum dado de demonstração nesta barbearia? (usado para o aviso no topo do painel) */
export async function hasDemoData(organizationId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.organizationId, organizationId), eq(clients.isDemo, true)))
    .limit(1);
  if (row) return true;
  const [staff] = await db
    .select({ id: staffMembers.id })
    .from(staffMembers)
    .where(and(eq(staffMembers.organizationId, organizationId), eq(staffMembers.isDemo, true), isNull(staffMembers.deletedAt)))
    .limit(1);
  return !!staff;
}

/** Apaga tudo o que tem is_demo = true (e o que depende disso), sem tocar nos dados reais. */
export async function clearDemo(tx: Tx, organizationId: string) {
  const demo = <T extends { organizationId: unknown; isDemo: unknown }>(t: T) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    and(eq((t as any).organizationId, organizationId), eq((t as any).isDemo, true));

  const demoStaff = (await tx.select({ id: staffMembers.id }).from(staffMembers).where(demo(staffMembers))).map((r) => r.id);
  const demoClients = (await tx.select({ id: clients.id }).from(clients).where(demo(clients))).map((r) => r.id);

  await tx.delete(reviews).where(demo(reviews));
  await tx.delete(messageLogs).where(demo(messageLogs));
  await tx.delete(notifications).where(demo(notifications));
  await tx.delete(loyaltyTransactions).where(demo(loyaltyTransactions));
  await tx.delete(loyaltyCards).where(demo(loyaltyCards));
  await tx.delete(subscriptionUsages).where(demo(subscriptionUsages));
  await tx.delete(subscriptionCharges).where(demo(subscriptionCharges));
  await tx.delete(subscriptionRequests).where(demo(subscriptionRequests));
  await tx.delete(clientSubscriptions).where(demo(clientSubscriptions));
  await tx
    .delete(subscriptionPlans)
    .where(and(demo(subscriptionPlans), sql`not exists (select 1 from ${clientSubscriptions} cs where cs.plan_id = "subscription_plans"."id")`));

  // Comissões e vales dos profissionais de demonstração (e os lançamentos marcados como demo).
  await tx.delete(commissionEntries).where(demo(commissionEntries));
  if (demoStaff.length) await tx.delete(commissionEntries).where(inArray(commissionEntries.staffMemberId, demoStaff));
  await tx.delete(staffAdvances).where(demo(staffAdvances));
  if (demoStaff.length) await tx.delete(staffAdvances).where(inArray(staffAdvances.staffMemberId, demoStaff));
  await tx.delete(commissionPayouts).where(demo(commissionPayouts));
  if (demoStaff.length) await tx.delete(commissionPayouts).where(inArray(commissionPayouts.staffMemberId, demoStaff));
  await tx.delete(expenses).where(demo(expenses));

  await tx.delete(orders).where(demo(orders));
  await tx.delete(stockMovements).where(demo(stockMovements));
  await tx.delete(walkInQueue).where(demo(walkInQueue));
  await tx.delete(waitlistEntries).where(demo(waitlistEntries));
  await tx.delete(appointments).where(demo(appointments));
  // Agendamentos reais que ficaram presos a um cliente ou barbeiro de demonstração também saem.
  if (demoClients.length) await tx.delete(appointments).where(inArray(appointments.clientId, demoClients));
  if (demoStaff.length) await tx.delete(appointments).where(inArray(appointments.staffMemberId, demoStaff));
  await tx.delete(cashSessions).where(demo(cashSessions));

  await tx.delete(products).where(demo(products));
  await tx.delete(clients).where(demo(clients));
  // Serviço de demonstração ainda usado por um agendamento real: só desativa.
  await tx
    .delete(services)
    .where(and(demo(services), sql`not exists (select 1 from appointment_services s where s.service_id = "services"."id")`, sql`not exists (select 1 from subscription_usages u where u.service_id = "services"."id")`));
  await tx.update(services).set({ isActive: false, deletedAt: new Date() }).where(demo(services));
  await tx.delete(staffMembers).where(demo(staffMembers));
}
