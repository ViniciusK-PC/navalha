import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { cashSessions, saasSubscriptions, staffMembers } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { hasDemoData } from "@/api/modules/demo/server";
import { maybeRunMaintenance } from "@/api/modules/maintenance/server";
import { can } from "@/shared/permissions";

/** Dados da moldura do painel (menu, faixa de teste grátis, status do caixa, dados de demonstração…). */
export async function getPanelShell() {
  const ctx = await requireActionContext(undefined, { read: true });
  const orgId = ctx.organization.id;
  await maybeRunMaintenance(orgId, ctx.settings.lastMaintenanceAt);
  const db = await getDb();
  const [subscription] = await db.select().from(saasSubscriptions).where(eq(saasSubscriptions.organizationId, orgId));

  let cashStatus: "open" | "closed" | null = null;
  if (can(ctx.role, "cash.manage")) {
    const [open] = await db
      .select({ id: cashSessions.id })
      .from(cashSessions)
      .where(and(eq(cashSessions.organizationId, orgId), eq(cashSessions.status, "open")))
      .limit(1);
    cashStatus = open ? "open" : "closed";
  }

  let planBadge: string | null = null;
  if (subscription?.status === "trialing" && subscription.trialEndsAt) {
    const days = Math.max(0, Math.ceil((subscription.trialEndsAt.getTime() - Date.now()) / 86_400_000));
    planBadge = days > 0 ? `Teste grátis · ${days} ${days === 1 ? "dia" : "dias"}` : "Teste grátis encerrado";
  }

  const hasDemo = ctx.role !== "barber" && (await hasDemoData(orgId));
  const viewAsBarbers =
    ctx.role === "admin"
      ? await db
          .select({ id: staffMembers.id, name: staffMembers.fullName })
          .from(staffMembers)
          .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isBarber, true), eq(staffMembers.isActive, true), isNull(staffMembers.deletedAt)))
          .orderBy(asc(staffMembers.sortOrder))
      : null;

  return { planBadge, cashStatus, hasDemo, viewAsBarbers };
}
