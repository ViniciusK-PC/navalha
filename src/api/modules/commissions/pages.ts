import { eq } from "drizzle-orm";
import { getDb } from "@/api/db";
import { staffMembers } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { commissionSummary } from "@/api/modules/commissions/queries";
import { can } from "@/shared/permissions";

/** Tela de comissões: a administração vê todos; cada profissional vê só a dele. */
export async function getCommissionsPage(period: { from: string; to: string }) {
  const ctx = await requireActionContext("commissions.own", { read: true });
  const isAdmin = can(ctx.role, "commissions.manage");
  const rows = await commissionSummary(ctx.organization.id, period, isAdmin ? undefined : (ctx.staffMember?.id ?? "00000000-0000-0000-0000-000000000000"));
  const db = await getDb();
  const phones = isAdmin
    ? await db.select({ id: staffMembers.id, phone: staffMembers.phone }).from(staffMembers).where(eq(staffMembers.organizationId, ctx.organization.id))
    : [];
  return { rows, staffPhones: Object.fromEntries(phones.map((p) => [p.id, p.phone])) as Record<string, string | null> };
}
