import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { notifications } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";

/** Página de notificações: as últimas 200 da pessoa nesta barbearia. */
export async function listNotifications(filters: { unreadOnly?: boolean } = {}) {
  const ctx = await requireActionContext(undefined, { read: true });
  const db = await getDb();
  return db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, ctx.user.id),
        eq(notifications.organizationId, ctx.organization.id),
        ...(filters.unreadOnly ? [isNull(notifications.readAt)] : []),
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(200);
}
