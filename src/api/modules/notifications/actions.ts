import { and, count, desc, eq, isNull } from "drizzle-orm";
import { getAppContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { notifications } from "@/api/db/schema";

export type NotificationItem = { id: string; title: string; body: string | null; link: string | null; readAt: Date | null; createdAt: Date };

/** Usado pelo sino (consulta a cada 30 s). */
export async function fetchNotifications(): Promise<{ unread: number; items: NotificationItem[] }> {
  const ctx = await getAppContext();
  if (!ctx) return { unread: 0, items: [] };
  const db = await getDb();
  const where = and(eq(notifications.userId, ctx.user.id), eq(notifications.organizationId, ctx.organization.id));
  const [items, [{ unread }]] = await Promise.all([
    db
      .select({ id: notifications.id, title: notifications.title, body: notifications.body, link: notifications.link, readAt: notifications.readAt, createdAt: notifications.createdAt })
      .from(notifications)
      .where(where)
      .orderBy(desc(notifications.createdAt))
      .limit(10),
    db.select({ unread: count() }).from(notifications).where(and(where, isNull(notifications.readAt))),
  ]);
  return { unread, items };
}

export async function markNotificationRead(id: string): Promise<void> {
  const ctx = await getAppContext();
  if (!ctx) return;
  const db = await getDb();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.userId, ctx.user.id)));
}

export async function markAllNotificationsRead(): Promise<void> {
  const ctx = await getAppContext();
  if (!ctx) return;
  const db = await getDb();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, ctx.user.id), eq(notifications.organizationId, ctx.organization.id), isNull(notifications.readAt)));
}
