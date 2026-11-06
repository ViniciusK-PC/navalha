import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb, rowsOf } from "@/api/db";
import {
  appointments,
  appointmentServices,
  clientNotes,
  clientPhotos,
  clientPreferences,
  clients,
  clientSubscriptions,
  loyaltyCards,
  orders,
  reviews,
  services,
  staffMembers,
  subscriptionPlans,
  users,
} from "@/api/db/schema";
import { normalizeSearch, onlyDigits } from "@/shared/validators";

export const PAGE_SIZE = 25;

export type ClientFilters = {
  q?: string;
  barbeiro?: string;
  filtro?: string;
  origem?: string;
  tag?: string;
  ordem?: string;
  pagina?: string;
};

/** Data prevista de retorno (em SQL): última visita + intervalo médio do cliente (ou o padrão). */
function expectedReturn(defaultDays: number): SQL {
  return sql`${clients.lastVisitAt} + (case when ${clients.visitsCount} >= 3 and ${clients.avgReturnDays} is not null then ${clients.avgReturnDays} else ${defaultDays} end) * interval '1 day'`;
}

function missingThreshold(defaultDays: number): SQL {
  return sql`greatest(2 * coalesce(${clients.avgReturnDays}, ${defaultDays}), 60) * interval '1 day'`;
}

export async function listClients(organizationId: string, filters: ClientFilters, defaultReturnDays: number) {
  const db = await getDb();
  // "Cliente avulso" (fila sem cadastro) não aparece nas listas.
  const where: SQL[] = [eq(clients.organizationId, organizationId), isNull(clients.deletedAt), sql`${clients.phoneWhatsapp} not like 'avulso-%'`];

  const q = normalizeSearch(filters.q ?? "");
  if (q) {
    const digits = onlyDigits(q);
    where.push(
      or(ilike(clients.searchText, `%${q}%`), ...(digits.length >= 4 ? [ilike(clients.phoneWhatsapp, `%${digits}%`)] : []))!,
    );
  }
  if (filters.barbeiro) where.push(eq(clients.preferredStaffId, filters.barbeiro));
  if (filters.origem) where.push(sql`${clients.source} = ${filters.origem}`);
  if (filters.tag) where.push(sql`${filters.tag} = any(${clients.tags})`);

  switch (filters.filtro) {
    case "para-retorno":
      where.push(
        sql`${clients.lastVisitAt} is not null and ${expectedReturn(defaultReturnDays)} between now() - interval '7 days' and now() + interval '7 days'`,
      );
      break;
    case "sumidos":
      where.push(sql`${clients.lastVisitAt} < now() - ${missingThreshold(defaultReturnDays)}`);
      break;
    case "aniversariantes":
      where.push(
        sql`extract(month from ${clients.birthDate}) = extract(month from (now() at time zone 'America/Sao_Paulo'))`,
      );
      break;
    case "com-faltas":
      where.push(sql`${clients.noShowCount} > 0`);
      break;
    case "bloqueados":
      where.push(eq(clients.onlineBookingBlocked, true));
      break;
    case "assinantes":
      where.push(
        sql`exists (select 1 from ${clientSubscriptions} cs where cs.client_id = "clients"."id" and cs.status in ('active','past_due'))`,
      );
      break;
    case "nunca-vieram":
      where.push(eq(clients.visitsCount, 0));
      break;
  }

  const order =
    filters.ordem === "ultima-visita"
      ? [sql`${clients.lastVisitAt} desc nulls last`]
      : filters.ordem === "total-gasto"
        ? [desc(clients.totalSpentCents)]
        : filters.ordem === "visitas"
          ? [desc(clients.visitsCount)]
          : filters.ordem === "recentes"
            ? [desc(clients.createdAt)]
            : [asc(clients.fullName)];

  const page = Math.max(1, Number(filters.pagina) || 1);
  const condition = and(...where);

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        client: clients,
        preferredStaffName: staffMembers.fullName,
        isSubscriber: sql<boolean>`exists (select 1 from ${clientSubscriptions} cs where cs.client_id = "clients"."id" and cs.status in ('active','past_due'))`,
        returnDue: sql<boolean>`coalesce(${expectedReturn(defaultReturnDays)} between now() - interval '7 days' and now() + interval '7 days', false)`,
        missing: sql<boolean>`coalesce(${clients.lastVisitAt} < now() - ${missingThreshold(defaultReturnDays)}, false)`,
      })
      .from(clients)
      .leftJoin(staffMembers, eq(staffMembers.id, clients.preferredStaffId))
      .where(condition)
      .orderBy(...order)
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(clients).where(condition),
  ]);

  const [{ all }] = await db
    .select({ all: count() })
    .from(clients)
    .where(and(eq(clients.organizationId, organizationId), isNull(clients.deletedAt), sql`${clients.phoneWhatsapp} not like 'avulso-%'`));

  return { rows, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), all };
}

export async function getClientProfile(organizationId: string, clientId: string) {
  const db = await getDb();
  const [client] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.organizationId, organizationId), isNull(clients.deletedAt)));
  if (!client) return null;

  const [prefs, photos, notes, history, subs, card, clientReviews] = await Promise.all([
    db.select().from(clientPreferences).where(eq(clientPreferences.clientId, clientId)),
    db.select().from(clientPhotos).where(eq(clientPhotos.clientId, clientId)).orderBy(desc(clientPhotos.createdAt)),
    db
      .select({ note: clientNotes, authorName: users.fullName })
      .from(clientNotes)
      .leftJoin(users, eq(users.id, clientNotes.authorId))
      .where(eq(clientNotes.clientId, clientId))
      .orderBy(desc(clientNotes.createdAt))
      .limit(100),
    db
      .select({
        appointment: appointments,
        staffName: staffMembers.fullName,
        orderTotal: orders.totalCents,
        orderNumber: orders.number,
      })
      .from(appointments)
      .leftJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
      .leftJoin(orders, eq(orders.appointmentId, appointments.id))
      .where(eq(appointments.clientId, clientId))
      .orderBy(desc(appointments.startsAt))
      .limit(100),
    db
      .select({ sub: clientSubscriptions, planName: subscriptionPlans.name })
      .from(clientSubscriptions)
      .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, clientSubscriptions.planId))
      .where(eq(clientSubscriptions.clientId, clientId))
      .orderBy(desc(clientSubscriptions.createdAt)),
    db.select().from(loyaltyCards).where(eq(loyaltyCards.clientId, clientId)),
    db.select().from(reviews).where(eq(reviews.clientId, clientId)).orderBy(desc(reviews.createdAt)),
  ]);

  const apptIds = history.map((h) => h.appointment.id);
  const svcRows = apptIds.length
    ? await db
        .select({ appointmentId: appointmentServices.appointmentId, name: services.name })
        .from(appointmentServices)
        .innerJoin(services, eq(services.id, appointmentServices.serviceId))
        .where(inArray(appointmentServices.appointmentId, apptIds))
    : [];

  return {
    client,
    preferences: prefs[0] ?? null,
    photos,
    notes,
    history: history.map((h) => ({
      ...h,
      services: svcRows.filter((s) => s.appointmentId === h.appointment.id).map((s) => s.name),
    })),
    subscriptions: subs,
    loyalty: card[0] ?? null,
    reviews: clientReviews,
  };
}

/** Busca rápida para seletores (agenda, comandas, fila). */
export async function searchClientsQuick(organizationId: string, term: string, limit = 8) {
  const db = await getDb();
  const q = normalizeSearch(term);
  const digits = onlyDigits(term);
  if (q.length < 2 && digits.length < 4) return [];
  return db
    .select({
      id: clients.id,
      fullName: clients.fullName,
      phoneWhatsapp: clients.phoneWhatsapp,
      noShowCount: clients.noShowCount,
    })
    .from(clients)
    .where(
      and(
        eq(clients.organizationId, organizationId),
        isNull(clients.deletedAt),
        sql`${clients.phoneWhatsapp} not like 'avulso-%'`,
        or(ilike(clients.searchText, `%${q}%`), ...(digits.length >= 4 ? [ilike(clients.phoneWhatsapp, `%${digits}%`)] : [])),
      ),
    )
    .orderBy(asc(clients.fullName))
    .limit(limit);
}

export async function clientTags(organizationId: string): Promise<string[]> {
  const db = await getDb();
  const result = await db.execute(
    sql`select distinct unnest(tags) as tag from clients where organization_id = ${organizationId} and deleted_at is null order by 1 limit 50`,
  );
  return rowsOf<{ tag: string }>(result).map((r) => r.tag);
}
