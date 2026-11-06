import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { staffMembers } from "@/api/db/schema";
import { ActionError } from "@/api/lib/actions";
import { requireActionContext } from "@/api/lib/auth/context";
import { reviewsData } from "@/api/modules/reviews/queries";
import { can } from "@/shared/permissions";

/** Tela de avaliações. Quem só tem a permissão "próprias" vê apenas as suas. */
export async function getReviewsPage(input: { from: string; to: string; staffId?: string; rating?: number }) {
  const ctx = await requireActionContext(undefined, { read: true });
  const all = can(ctx.role, "reviews.view");
  if (!all && !can(ctx.role, "reviews.own")) throw new ActionError("Você não tem permissão para fazer isso.", undefined, 403);

  const staffId = all ? input.staffId : (ctx.staffMember?.id ?? "00000000-0000-0000-0000-000000000000");
  const data = await reviewsData(ctx.organization.id, {
    from: input.from,
    to: input.to,
    staffId: staffId && /^[0-9a-f-]{36}$/.test(staffId) ? staffId : undefined,
    rating: input.rating && input.rating >= 1 && input.rating <= 5 ? input.rating : undefined,
  });
  const db = await getDb();
  const staff = all
    ? await db
        .select({ id: staffMembers.id, fullName: staffMembers.fullName })
        .from(staffMembers)
        .where(and(eq(staffMembers.organizationId, ctx.organization.id), eq(staffMembers.isBarber, true), isNull(staffMembers.deletedAt)))
        .orderBy(asc(staffMembers.sortOrder))
    : [];
  return { ...data, staff };
}
