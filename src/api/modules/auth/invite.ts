import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { hashToken } from "@/api/lib/auth/crypto";
import { getDb, type Tx } from "@/api/db";
import { invitations, memberships, organizations, staffMembers, users } from "@/api/db/schema";
import { audit } from "@/api/lib/audit";

/** Convite válido (não aceito, não cancelado, não expirado) a partir do token do link. */
export async function findInvitation(token: string) {
  const db = await getDb();
  const [row] = await db
    .select({ invitation: invitations, organization: organizations })
    .from(invitations)
    .innerJoin(organizations, eq(organizations.id, invitations.organizationId))
    .where(
      and(
        eq(invitations.tokenHash, hashToken(token)),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, new Date()),
        isNull(organizations.deletedAt),
      ),
    );
  return row ?? null;
}

/** Liga o usuário à barbearia do convite (cria ou reativa o acesso) e ao cadastro do profissional. */
export async function applyInvitation(
  tx: Tx,
  invitation: typeof invitations.$inferSelect,
  userId: string,
): Promise<void> {
  const [existing] = await tx
    .select()
    .from(memberships)
    .where(and(eq(memberships.organizationId, invitation.organizationId), eq(memberships.userId, userId)));

  if (existing) {
    await tx
      .update(memberships)
      .set({ role: existing.isOwner ? existing.role : invitation.role, status: "active" })
      .where(eq(memberships.id, existing.id));
  } else {
    await tx.insert(memberships).values({
      organizationId: invitation.organizationId,
      userId,
      role: invitation.role,
    });
  }

  if (invitation.staffMemberId) {
    await tx
      .update(staffMembers)
      .set({ userId })
      .where(and(eq(staffMembers.id, invitation.staffMemberId), eq(staffMembers.organizationId, invitation.organizationId)));
  }

  await tx.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, invitation.id));
  await tx.update(users).set({ lastOrganizationId: invitation.organizationId }).where(eq(users.id, userId));
  await audit(tx, {
    organizationId: invitation.organizationId,
    actorId: userId,
    entityType: "invitation",
    entityId: invitation.id,
    action: "accepted",
    metadata: { role: invitation.role },
  });
}
