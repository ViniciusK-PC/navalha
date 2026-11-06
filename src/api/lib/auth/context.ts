import "server-only";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { getDb } from "@/api/db";
import { memberships, organizations, organizationSettings, staffMembers } from "@/api/db/schema";
import { ActionError } from "@/api/lib/actions";
import { memoize } from "@/api/http/request-context";
import { can, type Permission, type Role } from "@/shared/permissions";
import { getSessionUser, type SessionUser } from "@/api/lib/auth/session";
import { readViewAs } from "@/api/lib/auth/view-as";

export type Organization = typeof organizations.$inferSelect;
export type OrganizationSettings = typeof organizationSettings.$inferSelect;
export type StaffMember = typeof staffMembers.$inferSelect;

export type AppContext = {
  user: SessionUser;
  organization: Organization;
  settings: OrganizationSettings;
  role: Role;
  isOwner: boolean;
  staffMember: StaffMember | null;
  organizations: { id: string; name: string; logoUrl: string | null; role: Role }[];
  /** Administrador no modo "Visualizar como" (somente leitura). */
  viewingAs: { name: string; roleLabel: string } | null;
};

/** Barbearia ativa do usuário logado (a última usada ou a primeira disponível). */
export function getAppContext(): Promise<AppContext | null> {
  return memoize("app-context", loadAppContext);
}

async function loadAppContext(): Promise<AppContext | null> {
  const user = await getSessionUser();
  if (!user) return null;

  const db = await getDb();
  const rows = await db
    .select({ membership: memberships, organization: organizations })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(
      and(
        eq(memberships.userId, user.id),
        eq(memberships.status, "active"),
        ne(memberships.role, "client"), // clientes usam o portal (/cliente)
        isNull(organizations.deletedAt),
      ),
    )
    .orderBy(asc(memberships.createdAt));

  if (rows.length === 0) return null;

  const current = rows.find((r) => r.organization.id === user.lastOrganizationId) ?? rows[0];
  const orgId = current.organization.id;

  const [settings] = await db
    .select()
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, orgId));

  const [staffMember] = await db
    .select()
    .from(staffMembers)
    .where(
      and(
        eq(staffMembers.organizationId, orgId),
        eq(staffMembers.userId, user.id),
        isNull(staffMembers.deletedAt),
      ),
    )
    .limit(1);

  let role: Role = current.membership.role;
  let viewStaff: StaffMember | null = staffMember ?? null;
  let viewingAs: AppContext["viewingAs"] = null;
  const viewAs = role === "admin" ? await readViewAs() : null;
  if (viewAs?.role === "receptionist") {
    role = "receptionist";
    viewStaff = null;
    viewingAs = { name: "Recepção", roleLabel: "Recepção" };
  } else if (viewAs?.role === "barber") {
    const [barber] = await db
      .select()
      .from(staffMembers)
      .where(and(eq(staffMembers.id, viewAs.staffId), eq(staffMembers.organizationId, orgId), isNull(staffMembers.deletedAt)));
    if (barber) {
      role = "barber";
      viewStaff = barber;
      viewingAs = { name: barber.fullName, roleLabel: "Barbeiro" };
    }
  }

  return {
    user,
    organization: current.organization,
    settings,
    role,
    isOwner: current.membership.isOwner && !viewingAs,
    staffMember: viewStaff,
    viewingAs,
    organizations: rows.map((r) => ({
      id: r.organization.id,
      name: r.organization.name,
      logoUrl: r.organization.logoUrl,
      role: r.membership.role,
    })),
  };
}

/** A pessoa é cliente (tem conta no portal) de alguma barbearia? */
export async function isClientUser(userId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.role, "client"), eq(memberships.status, "active")))
    .limit(1);
  return !!row;
}

/**
 * Exige login, barbearia e (opcional) permissão; responde com erro HTTP (401/403) em vez de redirecionar.
 * No modo "Visualizar como" só operações de leitura (`{ read: true }`) funcionam.
 */
export async function requireActionContext(permission?: Permission, options: { read?: boolean } = {}): Promise<AppContext> {
  const ctx = await getAppContext();
  if (!ctx || ctx.role === "client") throw new ActionError("Sua sessão expirou. Entre novamente.", undefined, 401);
  if (ctx.viewingAs && !options.read) {
    throw new ActionError("Você está no modo de visualização. Saia da visualização para fazer alterações.", undefined, 403);
  }
  if (permission && !can(ctx.role, permission)) {
    throw new ActionError("Você não tem permissão para fazer isso.", undefined, 403);
  }
  return ctx;
}
