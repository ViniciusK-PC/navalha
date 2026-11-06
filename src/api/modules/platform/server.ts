import "server-only";
import { and, asc, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import { ActionError } from "@/api/lib/actions";
import { getSessionUser } from "@/api/lib/auth/session";
import { asDate, getDb } from "@/api/db";
import {
  appointments,
  featureInterest,
  memberships,
  organizations,
  planChangeRequests,
  platformAdmins,
  saasSubscriptions,
  staffMembers,
  users,
} from "@/api/db/schema";

export async function isPlatformAdmin(userId: string) {
  const db = await getDb();
  const [row] = await db.select({ id: platformAdmins.userId }).from(platformAdmins).where(eq(platformAdmins.userId, userId));
  return !!row;
}

export async function requirePlatformAction() {
  const user = await getSessionUser();
  if (!user) throw new ActionError("Sua sessão expirou. Entre novamente.", undefined, 401);
  if (!(await isPlatformAdmin(user.id))) throw new ActionError("Acesso restrito.", undefined, 403);
  return user;
}

const activeStaff = sql<number>`(select count(*) from ${staffMembers} s where s.organization_id = "organizations"."id" and s.is_active and s.deleted_at is null and s.is_barber)::int`;
const appts30 = sql<number>`(select count(*) from ${appointments} a where a.organization_id = "organizations"."id" and a.created_at > now() - interval '30 days')::int`;
const lastActivity = sql<Date | null>`(select max(a.updated_at) from ${appointments} a where a.organization_id = "organizations"."id")`.mapWith(asDate);

export async function listOrganizations(filters: { q?: string; plan?: string; status?: string }) {
  const db = await getDb();
  const where: SQL[] = [isNull(organizations.deletedAt)];
  if (filters.q) {
    const like = `%${filters.q}%`;
    where.push(or(ilike(organizations.name, like), ilike(organizations.city, like), ilike(users.email, like))!);
  }
  if (filters.plan) where.push(sql`${saasSubscriptions.plan} = ${filters.plan}`);
  if (filters.status) where.push(sql`${saasSubscriptions.status} = ${filters.status}`);
  const rows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      city: organizations.city,
      state: organizations.state,
      createdAt: organizations.createdAt,
      ownerName: users.fullName,
      ownerEmail: users.email,
      plan: saasSubscriptions.plan,
      status: saasSubscriptions.status,
      trialEndsAt: saasSubscriptions.trialEndsAt,
      activeStaff,
      appts30,
      lastActivity,
    })
    .from(organizations)
    .leftJoin(saasSubscriptions, eq(saasSubscriptions.organizationId, organizations.id))
    .leftJoin(memberships, and(eq(memberships.organizationId, organizations.id), eq(memberships.isOwner, true)))
    .leftJoin(users, eq(users.id, memberships.userId))
    .where(and(...where))
    .orderBy(desc(organizations.createdAt))
    .limit(300);
  return rows.map((r) => ({ ...r, lastActivity: r.lastActivity ? new Date(r.lastActivity) : null }));
}

export async function organizationDetail(id: string) {
  const db = await getDb();
  const [org] = await db
    .select({ org: organizations, sub: saasSubscriptions, activeStaff, appts30, lastActivity })
    .from(organizations)
    .leftJoin(saasSubscriptions, eq(saasSubscriptions.organizationId, organizations.id))
    .where(eq(organizations.id, id));
  if (!org) return null;
  const [team, requests, interests] = await Promise.all([
    db
      .select({ name: users.fullName, email: users.email, role: memberships.role, isOwner: memberships.isOwner, status: memberships.status })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.organizationId, id), sql`${memberships.role} <> 'client'`))
      .orderBy(desc(memberships.isOwner), asc(users.fullName)),
    db.select().from(planChangeRequests).where(eq(planChangeRequests.organizationId, id)).orderBy(desc(planChangeRequests.createdAt)),
    db.select().from(featureInterest).where(eq(featureInterest.organizationId, id)),
  ]);
  return { ...org, lastActivity: org.lastActivity ? new Date(org.lastActivity) : null, team, requests, interests };
}

export async function listPlanRequests() {
  const db = await getDb();
  return db
    .select({ req: planChangeRequests, orgName: organizations.name, orgId: organizations.id, currentPlan: saasSubscriptions.plan, requestedBy: users.fullName })
    .from(planChangeRequests)
    .innerJoin(organizations, eq(organizations.id, planChangeRequests.organizationId))
    .leftJoin(saasSubscriptions, eq(saasSubscriptions.organizationId, organizations.id))
    .leftJoin(users, eq(users.id, planChangeRequests.requestedBy))
    .orderBy(sql`case when ${planChangeRequests.status} = 'pending' then 0 else 1 end`, desc(planChangeRequests.createdAt))
    .limit(200);
}

export async function listInterests() {
  const db = await getDb();
  return db
    .select({ feature: featureInterest.feature, orgName: organizations.name, orgId: organizations.id, createdAt: featureInterest.createdAt, userEmail: users.email })
    .from(featureInterest)
    .innerJoin(organizations, eq(organizations.id, featureInterest.organizationId))
    .leftJoin(users, eq(users.id, featureInterest.userId))
    .orderBy(desc(featureInterest.createdAt))
    .limit(500);
}
