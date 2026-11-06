import "server-only";
import { and, desc, eq, gte, lt, type SQL } from "drizzle-orm";
import { getDb } from "@/api/db";
import { clients, reviews, staffMembers } from "@/api/db/schema";
import { addDaysISO } from "@/api/modules/club/periods";
import { zonedDateTime } from "@/shared/time";

export type ReviewFilters = { from: string; to: string; staffId?: string; rating?: number };

/** Avaliações do período (com filtros) e os resumos: média por barbeiro, distribuição e tags. */
export async function reviewsData(organizationId: string, f: ReviewFilters) {
  const db = await getDb();
  const where: SQL[] = [
    eq(reviews.organizationId, organizationId),
    gte(reviews.createdAt, zonedDateTime(f.from, "00:00")),
    lt(reviews.createdAt, zonedDateTime(addDaysISO(f.to, 1), "00:00")),
  ];
  if (f.staffId) where.push(eq(reviews.staffMemberId, f.staffId));
  const all = await db
    .select({ review: reviews, clientName: clients.fullName, staffName: staffMembers.fullName })
    .from(reviews)
    .leftJoin(clients, eq(clients.id, reviews.clientId))
    .leftJoin(staffMembers, eq(staffMembers.id, reviews.staffMemberId))
    .where(and(...where))
    .orderBy(desc(reviews.createdAt));

  const distribution = [5, 4, 3, 2, 1].map((n) => ({ label: `${n} ★`, value: all.filter((r) => r.review.rating === n).length }));
  const byStaff = new Map<string, { name: string; sum: number; count: number }>();
  const tags = new Map<string, number>();
  for (const r of all) {
    const key = r.review.staffMemberId ?? "-";
    const s = byStaff.get(key) ?? { name: r.staffName ?? "Sem barbeiro", sum: 0, count: 0 };
    s.sum += r.review.rating;
    s.count += 1;
    byStaff.set(key, s);
    for (const t of r.review.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
  }
  const average = all.length ? all.reduce((a, r) => a + r.review.rating, 0) / all.length : null;
  const list = f.rating ? all.filter((r) => r.review.rating === f.rating) : all;

  return {
    list: list.slice(0, 300),
    total: all.length,
    average,
    distribution,
    perStaff: [...byStaff.values()].map((s) => ({ name: s.name, average: s.sum / s.count, count: s.count })).sort((a, b) => b.average - a.average),
    tags: [...tags.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count),
  };
}
