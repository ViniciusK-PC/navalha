import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { services, staffMembers } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { queueWithEstimates } from "@/api/modules/queue/server";

/** Tela da fila de chegada: fila com tempo estimado, barbeiros ativos e serviços. */
export async function getQueuePage() {
  const ctx = await requireActionContext("queue.view", { read: true });
  const db = await getDb();
  const orgId = ctx.organization.id;
  const [entries, staff, svc] = await Promise.all([
    queueWithEstimates(db, orgId),
    db
      .select({ id: staffMembers.id, fullName: staffMembers.fullName, nickname: staffMembers.nickname })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isBarber, true), eq(staffMembers.isActive, true), isNull(staffMembers.deletedAt)))
      .orderBy(asc(staffMembers.sortOrder)),
    db
      .select({ id: services.id, name: services.name })
      .from(services)
      .where(and(eq(services.organizationId, orgId), eq(services.isActive, true), isNull(services.deletedAt)))
      .orderBy(asc(services.sortOrder)),
  ]);
  return { entries, staff, services: svc };
}

/** Modo TV da fila. */
export async function getQueueTvPage() {
  const ctx = await requireActionContext("queue.view", { read: true });
  const db = await getDb();
  return queueWithEstimates(db, ctx.organization.id);
}
