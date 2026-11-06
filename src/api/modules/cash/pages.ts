import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/api/db";
import { cashSessions, users } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { sessionSummary } from "@/api/modules/cash/server";
import { todayISO, toISODate } from "@/shared/time";

/** Tela do caixa: sessão aberta (com totais) e histórico das últimas 30 fechadas. */
export async function getCashPage() {
  const ctx = await requireActionContext("cash.manage", { read: true });
  const db = await getDb();
  const orgId = ctx.organization.id;
  const [[open], history] = await Promise.all([
    db
      .select({ session: cashSessions, openedByName: users.fullName })
      .from(cashSessions)
      .leftJoin(users, eq(users.id, cashSessions.openedBy))
      .where(and(eq(cashSessions.organizationId, orgId), eq(cashSessions.status, "open")))
      .limit(1),
    db
      .select({ session: cashSessions, closedByName: users.fullName })
      .from(cashSessions)
      .leftJoin(users, eq(users.id, cashSessions.closedBy))
      .where(and(eq(cashSessions.organizationId, orgId), eq(cashSessions.status, "closed")))
      .orderBy(desc(cashSessions.openedAt))
      .limit(30),
  ]);

  const summary = open ? await sessionSummary(db, open.session.id) : null;

  return {
    current:
      summary && open
        ? {
            openedAt: open.session.openedAt,
            openedByName: open.openedByName,
            openingAmountCents: open.session.openingAmountCents,
            byMethod: summary.byMethod,
            movements: summary.movements.map((m) => ({ id: m.id, type: m.type, amountCents: m.amountCents, reason: m.reason, createdAt: m.createdAt })),
            expectedCash: summary.expectedCash,
            tipsCents: summary.tipsCents,
            ordersCount: summary.ordersCount,
            totalCents: summary.totalCents,
            stale: toISODate(open.session.openedAt) !== todayISO(),
          }
        : null,
    history: history.map((h) => ({
      id: h.session.id,
      openedAt: h.session.openedAt,
      closedAt: h.session.closedAt,
      openingAmountCents: h.session.openingAmountCents,
      differenceCents: h.session.differenceCents,
      notes: h.session.notes,
      closedByName: h.closedByName,
    })),
  };
}
