import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db, Tx } from "@/api/db";
import { memberships, notifications, staffMembers, users } from "@/api/db/schema";
import type { Role } from "@/shared/permissions";

type Notice = { type: string; title: string; body?: string; link?: string };

/** Notifica todos os membros ativos com os papéis informados (ex.: administração e recepção).
 *  Respeita quem desligou aquele tipo de aviso em Configurações › Notificações. */
export async function notifyRoles(db: Db | Tx, organizationId: string, roles: Role[], notice: Notice): Promise<void> {
  const rows = await db
    .select({ userId: memberships.userId, prefs: users.notificationPrefs })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(memberships.organizationId, organizationId),
        eq(memberships.status, "active"),
        inArray(memberships.role, roles),
      ),
    );
  const members = rows.filter((m) => m.prefs?.[notice.type] !== false);
  if (!members.length) return;
  await db.insert(notifications).values(
    members.map((m) => ({
      organizationId,
      userId: m.userId,
      type: notice.type,
      title: notice.title,
      body: notice.body ?? null,
      link: notice.link ?? null,
    })),
  );
}

/** Notifica o profissional (se ele tiver login) além de administração e recepção. */
export async function notifyStaffAndDesk(db: Db | Tx, organizationId: string, staffMemberId: string | null, notice: Notice) {
  await notifyRoles(db, organizationId, ["admin", "receptionist"], notice);
  if (!staffMemberId) return;
  const [staff] = await db
    .select({ userId: staffMembers.userId, prefs: users.notificationPrefs })
    .from(staffMembers)
    .leftJoin(users, eq(users.id, staffMembers.userId))
    .where(eq(staffMembers.id, staffMemberId));
  if (!staff?.userId || staff.prefs?.[notice.type] === false) return;
  const [member] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.organizationId, organizationId), eq(memberships.userId, staff.userId)));
  if (member?.role === "barber") {
    await db.insert(notifications).values({
      organizationId,
      userId: staff.userId,
      type: notice.type,
      title: notice.title,
      body: notice.body ?? null,
      link: notice.link ?? null,
    });
  }
}
