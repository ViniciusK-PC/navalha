import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { staffMembers } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { FILES_URL_PREFIX } from "@/api/lib/uploads";
import { clientTags, getClientProfile, listClients, type ClientFilters } from "@/api/modules/clients/queries";
import { canSeeClientContact } from "@/shared/permissions";

async function barbersOf(organizationId: string) {
  const db = await getDb();
  return db
    .select({ id: staffMembers.id, fullName: staffMembers.fullName })
    .from(staffMembers)
    .where(and(eq(staffMembers.organizationId, organizationId), eq(staffMembers.isBarber, true), isNull(staffMembers.deletedAt)))
    .orderBy(asc(staffMembers.sortOrder));
}

/** Lista de clientes com filtros, busca e paginação. */
export async function getClientsPage(filters: ClientFilters) {
  const ctx = await requireActionContext("clients.view", { read: true });
  const orgId = ctx.organization.id;
  const [list, barbers, tags] = await Promise.all([
    listClients(orgId, filters, ctx.settings.defaultReturnDays),
    barbersOf(orgId),
    clientTags(orgId),
  ]);
  const showContact = canSeeClientContact(ctx.role, ctx.settings);
  return {
    rows: list.rows.map((r) => ({
      id: r.client.id,
      fullName: r.client.fullName,
      phoneWhatsapp: showContact ? r.client.phoneWhatsapp : null,
      lastVisitAt: r.client.lastVisitAt,
      visitsCount: r.client.visitsCount,
      totalSpentCents: r.client.totalSpentCents,
      birthDate: r.client.birthDate,
      onlineBookingBlocked: r.client.onlineBookingBlocked,
      noShowCount: r.client.noShowCount,
      tags: r.client.tags,
      preferredStaffName: r.preferredStaffName,
      isSubscriber: r.isSubscriber,
      returnDue: r.returnDue,
      missing: r.missing,
    })),
    page: list.page,
    pages: list.pages,
    total: list.total,
    all: list.all,
    barbers,
    tags,
  };
}

/** Ficha completa de um cliente. Retorna null se não existir nesta barbearia. */
export async function getClientPage(clientId: string) {
  const ctx = await requireActionContext("clients.view", { read: true });
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return null;
  const data = await getClientProfile(ctx.organization.id, clientId);
  if (!data) return null;
  const barbers = await barbersOf(ctx.organization.id);
  const showContact = canSeeClientContact(ctx.role, ctx.settings);
  return {
    ...data,
    client: { ...data.client, phoneWhatsapp: showContact ? data.client.phoneWhatsapp : "" },
    photos: data.photos.map((ph) => ({
      id: ph.id,
      url: `${FILES_URL_PREFIX}${ph.storagePath}`,
      kind: ph.kind,
      caption: ph.caption,
      createdAt: ph.createdAt,
    })),
    barbers,
  };
}
