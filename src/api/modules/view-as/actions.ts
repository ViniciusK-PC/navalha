import { and, eq, isNull } from "drizzle-orm";
import { deleteCookie, setCookie } from "@/api/http/request-context";
import type { WithRedirect } from "@/shared/action-result";
import { ActionError, runAction, type ActionResult } from "@/api/lib/actions";
import { getSessionUser } from "@/api/lib/auth/session";
import { VIEW_AS_COOKIE, type ViewAs } from "@/api/lib/auth/view-as";
import { getDb } from "@/api/db";
import { clients, memberships, staffMembers } from "@/api/db/schema";

/** Barbearia em que a pessoa é administradora de verdade (ignora o modo de visualização). */
async function adminOrganizationId(): Promise<string> {
  const user = await getSessionUser();
  if (!user) throw new ActionError("Sua sessão expirou. Entre novamente.");
  const db = await getDb();
  const rows = await db
    .select({ orgId: memberships.organizationId })
    .from(memberships)
    .where(and(eq(memberships.userId, user.id), eq(memberships.role, "admin"), eq(memberships.status, "active")));
  const current = rows.find((r) => r.orgId === user.lastOrganizationId) ?? rows[0];
  if (!current) throw new ActionError("Somente a administração pode usar a visualização.");
  return current.orgId;
}

export async function startViewAs(target: ViewAs): Promise<ActionResult<WithRedirect>> {
  return runAction(async () => {
    const orgId = await adminOrganizationId();
    const db = await getDb();
    if (target.role === "barber") {
      const [s] = await db
        .select({ id: staffMembers.id })
        .from(staffMembers)
        .where(and(eq(staffMembers.id, target.staffId), eq(staffMembers.organizationId, orgId), isNull(staffMembers.deletedAt)));
      if (!s) throw new ActionError("Profissional não encontrado.");
    }
    if (target.role === "client") {
      const [c] = await db.select({ id: clients.id }).from(clients).where(and(eq(clients.id, target.clientId), eq(clients.organizationId, orgId), isNull(clients.deletedAt)));
      if (!c) throw new ActionError("Cliente não encontrado.");
    }
    setCookie(VIEW_AS_COOKIE, JSON.stringify(target), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 4 });
    return { redirectTo: target.role === "client" ? "/cliente" : "/app" };
  });
}

export async function stopViewAs(): Promise<ActionResult<WithRedirect>> {
  return runAction(async () => {
    deleteCookie(VIEW_AS_COOKIE);
    return { redirectTo: "/app" };
  });
}
