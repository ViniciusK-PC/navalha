import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { openingHours, paymentMethods, services, staffMembers } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";

/** Dados já salvos da configuração inicial (passos de horários, serviços, equipe e pagamentos). */
export async function getOnboardingPage() {
  const ctx = await requireActionContext("settings.organization", { read: true });
  const orgId = ctx.organization.id;
  const db = await getDb();
  const [hours, existingServices, staff, methods] = await Promise.all([
    db.select().from(openingHours).where(eq(openingHours.organizationId, orgId)),
    db
      .select({ name: services.name, priceCents: services.priceCents, durationMin: services.durationMin })
      .from(services)
      .where(and(eq(services.organizationId, orgId), isNull(services.deletedAt)))
      .orderBy(asc(services.sortOrder)),
    db
      .select({ id: staffMembers.id, fullName: staffMembers.fullName, userId: staffMembers.userId })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), isNull(staffMembers.deletedAt))),
    db.select().from(paymentMethods).where(eq(paymentMethods.organizationId, orgId)).orderBy(asc(paymentMethods.sortOrder)),
  ]);
  return { hours, existingServices, staff, methods };
}
