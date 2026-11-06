import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { serviceCategories, services, staffMembers, staffServices } from "@/api/db/schema";

export type ServiceRow = typeof services.$inferSelect & {
  staff: { staffMemberId: string; priceCents: number | null; durationMin: number | null }[];
};

export async function listServiceCatalog(organizationId: string) {
  const db = await getDb();
  const [categories, rows, links, barbers] = await Promise.all([
    db
      .select()
      .from(serviceCategories)
      .where(eq(serviceCategories.organizationId, organizationId))
      .orderBy(asc(serviceCategories.sortOrder), asc(serviceCategories.name)),
    db
      .select()
      .from(services)
      .where(and(eq(services.organizationId, organizationId), isNull(services.deletedAt)))
      .orderBy(asc(services.sortOrder), asc(services.name)),
    db.select().from(staffServices).where(eq(staffServices.organizationId, organizationId)),
    db
      .select({
        id: staffMembers.id,
        fullName: staffMembers.fullName,
        nickname: staffMembers.nickname,
        isActive: staffMembers.isActive,
      })
      .from(staffMembers)
      .where(
        and(eq(staffMembers.organizationId, organizationId), eq(staffMembers.isBarber, true), isNull(staffMembers.deletedAt)),
      )
      .orderBy(asc(staffMembers.sortOrder)),
  ]);

  const byService = new Map<string, ServiceRow["staff"]>();
  for (const l of links) {
    const list = byService.get(l.serviceId) ?? [];
    list.push({ staffMemberId: l.staffMemberId, priceCents: l.priceCents, durationMin: l.durationMin });
    byService.set(l.serviceId, list);
  }

  return {
    categories,
    services: rows.map((s) => ({ ...s, staff: byService.get(s.id) ?? [] })) as ServiceRow[],
    barbers,
  };
}
