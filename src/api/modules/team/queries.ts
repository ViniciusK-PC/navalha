import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, notInArray } from "drizzle-orm";
import { getDb } from "@/api/db";
import {
  appointments,
  invitations,
  memberships,
  services,
  staffMembers,
  staffServices,
  staffTimeOff,
  staffWorkingHours,
  users,
} from "@/api/db/schema";
import type { Role } from "@/shared/permissions";

export type AccessInfo =
  | { kind: "member"; role: Role; status: "active" | "invited" | "disabled"; isOwner: boolean; email: string }
  | { kind: "invited"; role: Role; email: string; expiresAt: Date; invitationId: string }
  | { kind: "none" };

export async function listTeam(organizationId: string) {
  const db = await getDb();
  const [staff, members, pending] = await Promise.all([
    db
      .select()
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, organizationId), isNull(staffMembers.deletedAt)))
      .orderBy(asc(staffMembers.sortOrder), asc(staffMembers.fullName)),
    db
      .select({ membership: memberships, email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.organizationId, organizationId)),
    pendingInvitations(organizationId),
  ]);

  return staff.map((s) => ({ ...s, access: accessFor(s, members, pending) }));
}

export async function getStaffDetail(organizationId: string, staffMemberId: string) {
  const db = await getDb();
  const [staff] = await db
    .select()
    .from(staffMembers)
    .where(
      and(eq(staffMembers.id, staffMemberId), eq(staffMembers.organizationId, organizationId), isNull(staffMembers.deletedAt)),
    );
  if (!staff) return null;

  const [hours, timeOff, links, allServices, members, pending, [future]] = await Promise.all([
    db.select().from(staffWorkingHours).where(eq(staffWorkingHours.staffMemberId, staff.id)),
    db
      .select()
      .from(staffTimeOff)
      .where(and(eq(staffTimeOff.staffMemberId, staff.id), gt(staffTimeOff.endsAt, new Date(Date.now() - 30 * 86_400_000))))
      .orderBy(desc(staffTimeOff.startsAt)),
    db.select().from(staffServices).where(eq(staffServices.staffMemberId, staff.id)),
    db
      .select({ id: services.id, name: services.name, durationMin: services.durationMin, priceCents: services.priceCents, isActive: services.isActive })
      .from(services)
      .where(and(eq(services.organizationId, organizationId), isNull(services.deletedAt)))
      .orderBy(asc(services.sortOrder), asc(services.name)),
    db
      .select({ membership: memberships, email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.organizationId, organizationId)),
    pendingInvitations(organizationId),
    db
      .select({ id: appointments.id })
      .from(appointments)
      .where(
        and(
          eq(appointments.staffMemberId, staff.id),
          gt(appointments.startsAt, new Date()),
          notInArray(appointments.status, ["cancelled", "no_show", "completed"]),
        ),
      )
      .limit(1),
  ]);

  return {
    staff,
    hours,
    timeOff,
    links,
    services: allServices,
    access: accessFor(staff, members, pending),
    hasFutureAppointments: !!future,
  };
}

async function pendingInvitations(organizationId: string) {
  const db = await getDb();
  return db
    .select()
    .from(invitations)
    .where(
      and(
        eq(invitations.organizationId, organizationId),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, new Date()),
      ),
    );
}

function accessFor(
  staff: typeof staffMembers.$inferSelect,
  members: { membership: typeof memberships.$inferSelect; email: string }[],
  pending: (typeof invitations.$inferSelect)[],
): AccessInfo {
  if (staff.userId) {
    const m = members.find((x) => x.membership.userId === staff.userId);
    if (m) {
      return {
        kind: "member",
        role: m.membership.role,
        status: m.membership.status,
        isOwner: m.membership.isOwner,
        email: m.email,
      };
    }
  }
  const invite = pending.find((i) => i.staffMemberId === staff.id);
  if (invite) {
    return { kind: "invited", role: invite.role, email: invite.email, expiresAt: invite.expiresAt, invitationId: invite.id };
  }
  return { kind: "none" };
}

export async function countActiveAdmins(organizationId: string): Promise<number> {
  const db = await getDb();
  const rows = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.organizationId, organizationId),
        eq(memberships.role, "admin"),
        inArray(memberships.status, ["active"]),
      ),
    );
  return rows.length;
}
