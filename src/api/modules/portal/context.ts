import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { ActionError } from "@/api/lib/actions";
import { memoize } from "@/api/http/request-context";
import { getSessionUser, type SessionUser } from "@/api/lib/auth/session";
import { readViewAs } from "@/api/lib/auth/view-as";
import { getDb } from "@/api/db";
import { clients, memberships, organizations, organizationSettings } from "@/api/db/schema";

export type PortalContext = {
  user: SessionUser;
  organization: typeof organizations.$inferSelect;
  settings: typeof organizationSettings.$inferSelect;
  client: typeof clients.$inferSelect;
  organizations: { id: string; name: string; logoUrl: string | null }[];
  /** Administrador vendo o portal deste cliente (somente leitura). */
  preview: boolean;
};

/** Prévia do portal para o administrador ("Visualizar como" › cliente). */
async function previewContext(user: SessionUser): Promise<PortalContext | null> {
  const viewAs = await readViewAs();
  if (viewAs?.role !== "client") return null;
  const db = await getDb();
  const [row] = await db
    .select({ org: organizations, client: clients })
    .from(clients)
    .innerJoin(organizations, eq(organizations.id, clients.organizationId))
    .innerJoin(memberships, and(eq(memberships.organizationId, clients.organizationId), eq(memberships.userId, user.id), eq(memberships.role, "admin"), eq(memberships.status, "active")))
    .where(and(eq(clients.id, viewAs.clientId), isNull(clients.deletedAt)));
  if (!row) return null;
  const [settings] = await db.select().from(organizationSettings).where(eq(organizationSettings.organizationId, row.org.id));
  return { user, organization: row.org, settings, client: row.client, organizations: [], preview: true };
}

/** Cliente logado: barbearia atual (a última usada) e a ficha dele nessa barbearia. */
export function getPortalContext(): Promise<PortalContext | null> {
  return memoize("portal-context", loadPortalContext);
}

async function loadPortalContext(): Promise<PortalContext | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const preview = await previewContext(user);
  if (preview) return preview;
  const db = await getDb();
  const rows = await db
    .select({ org: organizations, client: clients })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .innerJoin(clients, and(eq(clients.organizationId, memberships.organizationId), eq(clients.userId, user.id), isNull(clients.deletedAt)))
    .where(and(eq(memberships.userId, user.id), eq(memberships.role, "client"), eq(memberships.status, "active"), isNull(organizations.deletedAt)))
    .orderBy(asc(memberships.createdAt));
  if (!rows.length) return null;
  const current = rows.find((r) => r.org.id === user.lastOrganizationId) ?? rows[0];
  const [settings] = await db.select().from(organizationSettings).where(eq(organizationSettings.organizationId, current.org.id));
  return {
    user,
    organization: current.org,
    settings,
    client: current.client,
    organizations: rows.map((r) => ({ id: r.org.id, name: r.org.name, logoUrl: r.org.logoUrl })),
    preview: false,
  };
}

export async function requirePortalAction(): Promise<PortalContext> {
  const ctx = await getPortalContext();
  if (!ctx) throw new ActionError("Sua sessão expirou. Entre novamente.", undefined, 401);
  if (ctx.preview) throw new ActionError("Você está no modo de visualização. Saia da visualização para fazer alterações.", undefined, 403);
  return ctx;
}
