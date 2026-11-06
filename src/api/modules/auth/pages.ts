import { eq } from "drizzle-orm";
import { getDb } from "@/api/db";
import { staffMembers, users } from "@/api/db/schema";
import { findInvitation } from "@/api/modules/auth/invite";

/** Dados da página de convite (/convite/<token>). Retorna null se o convite não vale mais. */
export async function getInvitationPage(token: string) {
  const found = await findInvitation(token);
  if (!found) return null;
  const { invitation, organization } = found;
  const db = await getDb();
  const [existingAccount] = await db.select({ id: users.id }).from(users).where(eq(users.email, invitation.email));
  const [staff] = invitation.staffMemberId
    ? await db.select({ fullName: staffMembers.fullName }).from(staffMembers).where(eq(staffMembers.id, invitation.staffMemberId))
    : [];
  return {
    organizationName: organization.name,
    role: invitation.role,
    invitedEmail: invitation.email,
    hasAccount: !!existingAccount,
    staffName: staff?.fullName ?? "",
  };
}
