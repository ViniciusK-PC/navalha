import "server-only";
import type { Db, Tx } from "@/api/db";
import { auditLogs } from "@/api/db/schema";

type AuditEntry = {
  organizationId: string;
  actorId: string | null;
  entityType: string;
  entityId?: string | null;
  action: string;
  metadata?: Record<string, unknown>;
};

export async function audit(db: Db | Tx, entry: AuditEntry): Promise<void> {
  await db.insert(auditLogs).values({
    organizationId: entry.organizationId,
    actorId: entry.actorId,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    action: entry.action,
    metadata: entry.metadata ?? {},
  });
}
