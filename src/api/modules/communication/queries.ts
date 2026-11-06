import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, sql, type SQL } from "drizzle-orm";
import type { AppContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import {
  appointments,
  appointmentServices,
  clients,
  clientSubscriptions,
  loyaltyCards,
  messageLogs,
  messageTemplates,
  services,
  staffMembers,
  users,
} from "@/api/db/schema";
import { formatDate, formatTime } from "@/shared/format";
import { addDaysISO } from "@/api/modules/club/periods";
import { manageToken } from "@/api/modules/scheduling/server";
import { todayISO, zonedDateTime } from "@/shared/time";
import { fillTemplate } from "@/shared/whatsapp";

export async function listTemplates(organizationId: string) {
  const db = await getDb();
  return db.select().from(messageTemplates).where(eq(messageTemplates.organizationId, organizationId)).orderBy(asc(messageTemplates.category), asc(messageTemplates.name));
}

export type QueueItem = {
  key: string;
  clientId: string;
  clientName: string;
  phone: string;
  text: string;
  templateId: string | null;
  appointmentId?: string;
  detail?: string;
};

/** Lembretes: agendamentos de hoje e amanhã ainda não lembrados. */
export async function reminderQueue(ctx: AppContext, baseUrl: string): Promise<{ today: QueueItem[]; tomorrow: QueueItem[] }> {
  const db = await getDb();
  const orgId = ctx.organization.id;
  const today = todayISO();
  const start = zonedDateTime(today, "00:00");
  const end = zonedDateTime(addDaysISO(today, 2), "00:00");
  const rows = await db
    .select({ appt: appointments, clientName: clients.fullName, phone: clients.phoneWhatsapp, staffName: staffMembers.fullName, staffNick: staffMembers.nickname })
    .from(appointments)
    .innerJoin(clients, eq(clients.id, appointments.clientId))
    .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
    .where(
      and(
        eq(appointments.organizationId, orgId),
        gte(appointments.startsAt, new Date(Math.max(start.getTime(), Date.now()))),
        lt(appointments.startsAt, end),
        inArray(appointments.status, ["scheduled", "confirmed"]),
        isNull(appointments.reminderSentAt),
        sql`${clients.phoneWhatsapp} not like 'avulso-%'`,
        ...(ctx.role === "barber" ? [eq(appointments.staffMemberId, ctx.staffMember?.id ?? "00000000-0000-0000-0000-000000000000")] : []),
      ),
    )
    .orderBy(asc(appointments.startsAt));
  const ids = rows.map((r) => r.appt.id);
  const svc = ids.length
    ? await db
        .select({ appointmentId: appointmentServices.appointmentId, name: services.name })
        .from(appointmentServices)
        .innerJoin(services, eq(services.id, appointmentServices.serviceId))
        .where(inArray(appointmentServices.appointmentId, ids))
    : [];
  const templates = await db
    .select()
    .from(messageTemplates)
    .where(and(eq(messageTemplates.organizationId, orgId), inArray(messageTemplates.key, ["reminder_day_before", "reminder_same_day"])));
  const tSame = templates.find((t) => t.key === "reminder_same_day" && t.isActive);
  const tBefore = templates.find((t) => t.key === "reminder_day_before" && t.isActive);

  const out = { today: [] as QueueItem[], tomorrow: [] as QueueItem[] };
  for (const r of rows) {
    const isToday = r.appt.startsAt.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) === today;
    const t = isToday ? tSame : tBefore;
    if (!t) continue;
    const vars = {
      primeiro_nome: r.clientName.split(" ")[0],
      nome: r.clientName,
      barbearia: ctx.organization.name,
      barbeiro: r.staffNick || r.staffName.split(" ")[0],
      servicos: svc.filter((s) => s.appointmentId === r.appt.id).map((s) => s.name).join(" + "),
      data: formatDate(r.appt.startsAt),
      hora: formatTime(r.appt.startsAt),
      link_gerenciar: `${baseUrl}/a/${manageToken(r.appt.id)}`,
      link_agendamento: `${baseUrl}/b/${ctx.organization.slug}`,
    };
    const item: QueueItem = {
      key: r.appt.id,
      clientId: r.appt.clientId,
      clientName: r.clientName,
      phone: r.phone,
      text: fillTemplate(t.body, vars),
      templateId: t.id,
      appointmentId: r.appt.id,
      detail: `${vars.data} às ${vars.hora} · ${vars.servicos} com ${vars.barbeiro}`,
    };
    (isToday ? out.today : out.tomorrow).push(item);
  }
  return out;
}

export const SEGMENTS = {
  todos: "Todos com consentimento",
  "para-retorno": "Para retorno (esta semana)",
  sumidos: "Sumidos",
  aniversariantes: "Aniversariantes do mês",
  assinantes: "Assinantes do clube",
  "nao-assinantes": "Não assinantes",
  barbeiro: "Clientes de um barbeiro",
  servico: "Fizeram um serviço (90 dias)",
} as const;
export type Segment = keyof typeof SEGMENTS;

/** Clientes do segmento (só quem aceitou receber mensagens), com a mensagem já preenchida. */
export async function campaignRecipients(
  ctx: AppContext,
  input: { segment: Segment; staffId?: string; serviceId?: string; templateId: string },
  baseUrl: string,
): Promise<QueueItem[]> {
  const db = await getDb();
  const orgId = ctx.organization.id;
  const def = ctx.settings.defaultReturnDays;
  const [template] = await db
    .select()
    .from(messageTemplates)
    .where(and(eq(messageTemplates.id, input.templateId), eq(messageTemplates.organizationId, orgId)));
  if (!template) return [];

  const expected = sql`${clients.lastVisitAt} + (case when ${clients.visitsCount} >= 3 and ${clients.avgReturnDays} is not null then ${clients.avgReturnDays} else ${def} end) * interval '1 day'`;
  const where: SQL[] = [
    eq(clients.organizationId, orgId),
    isNull(clients.deletedAt),
    isNotNull(clients.marketingConsentAt),
    sql`${clients.phoneWhatsapp} not like 'avulso-%'`,
  ];
  const subExists = sql`exists (select 1 from ${clientSubscriptions} cs where cs.client_id = "clients"."id" and cs.status in ('active','past_due'))`;
  switch (input.segment) {
    case "para-retorno":
      where.push(sql`${clients.lastVisitAt} is not null and ${expected} between now() - interval '7 days' and now() + interval '7 days'`);
      break;
    case "sumidos":
      where.push(sql`${clients.lastVisitAt} < now() - greatest(2 * coalesce(${clients.avgReturnDays}, ${def}), 60) * interval '1 day'`);
      break;
    case "aniversariantes":
      where.push(sql`extract(month from ${clients.birthDate}) = extract(month from (now() at time zone 'America/Sao_Paulo'))`);
      break;
    case "assinantes":
      where.push(subExists);
      break;
    case "nao-assinantes":
      where.push(sql`not ${subExists}`);
      break;
    case "barbeiro":
      if (input.staffId) where.push(eq(clients.preferredStaffId, input.staffId));
      break;
    case "servico":
      if (input.serviceId) {
        where.push(
          sql`exists (select 1 from ${appointments} a join ${appointmentServices} s on s.appointment_id = a.id where a.client_id = "clients"."id" and s.service_id = ${input.serviceId} and a.status = 'completed' and a.starts_at > now() - interval '90 days')`,
        );
      }
      break;
  }

  const rows = await db
    .select({ client: clients, stamps: loyaltyCards.stamps })
    .from(clients)
    .leftJoin(loyaltyCards, eq(loyaltyCards.clientId, clients.id))
    .where(and(...where))
    .orderBy(asc(clients.fullName))
    .limit(500);

  return rows.map((r) => {
    const days = r.client.lastVisitAt ? Math.floor((Date.now() - r.client.lastVisitAt.getTime()) / 86_400_000) : "";
    const stamps = r.stamps ?? 0;
    return {
      key: r.client.id,
      clientId: r.client.id,
      clientName: r.client.fullName,
      phone: r.client.phoneWhatsapp,
      templateId: template.id,
      text: fillTemplate(template.body, {
        primeiro_nome: r.client.fullName.split(" ")[0],
        nome: r.client.fullName,
        barbearia: ctx.organization.name,
        link_agendamento: `${baseUrl}/b/${ctx.organization.slug}`,
        dias_desde_ultima_visita: days,
        selos: stamps,
        selos_faltando: Math.max(0, ctx.settings.loyaltyStampsRequired - stamps),
        chave_pix: ctx.settings.pixKey ?? "",
      }),
    };
  });
}

export async function listMessageLogs(organizationId: string) {
  const db = await getDb();
  return db
    .select({ log: messageLogs, clientName: clients.fullName, templateName: messageTemplates.name, sentByName: users.fullName })
    .from(messageLogs)
    .leftJoin(clients, eq(clients.id, messageLogs.clientId))
    .leftJoin(messageTemplates, eq(messageTemplates.id, messageLogs.templateId))
    .leftJoin(users, eq(users.id, messageLogs.sentBy))
    .where(eq(messageLogs.organizationId, organizationId))
    .orderBy(desc(messageLogs.createdAt))
    .limit(200);
}
