import { and, count, eq, isNull, ne } from "drizzle-orm";
import { getDb } from "@/api/db";
import { appointments, cashSessions, invitations, orders, services, staffMembers, staffWorkingHours } from "@/api/db/schema";
import { ActionError } from "@/api/lib/actions";
import { type AppContext, requireActionContext } from "@/api/lib/auth/context";
import { getBaseUrl } from "@/api/lib/url";
import { reminderQueue } from "@/api/modules/communication/queries";
import { messagesFor } from "@/api/modules/dashboard/messages";
import {
  adminDashboard,
  barberDay,
  birthdaysThisWeek,
  cashSummary,
  chairsNow,
  dashboardCharts,
  deskCounters,
  lowStock,
  returnRadar,
  todayAppointments,
} from "@/api/modules/dashboard/queries";

export type ChecklistItem = { label: string; href: string; done: boolean };

/** Primeiros passos do Início (só administração). */
export async function getGettingStarted(): Promise<ChecklistItem[]> {
  const ctx = await requireActionContext("dashboard.view", { read: true });
  if (ctx.role !== "admin") return [];
  const orgId = ctx.organization.id;
  const ownEmail = ctx.user.email;
  const db = await getDb();
  const [[serviceCount], [staffCount], [hoursCount], [inviteCount], [onlineCount], [cashCount], [orderCount]] = await Promise.all([
    db
      .select({ value: count() })
      .from(services)
      .where(and(eq(services.organizationId, orgId), eq(services.isActive, true), isNull(services.deletedAt))),
    db
      .select({ value: count() })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isActive, true), isNull(staffMembers.deletedAt))),
    db.select({ value: count() }).from(staffWorkingHours).where(eq(staffWorkingHours.organizationId, orgId)),
    db
      .select({ value: count() })
      .from(invitations)
      .where(and(eq(invitations.organizationId, orgId), ne(invitations.email, ownEmail))),
    db.select({ value: count() }).from(appointments).where(and(eq(appointments.organizationId, orgId), eq(appointments.source, "online"))),
    db.select({ value: count() }).from(cashSessions).where(eq(cashSessions.organizationId, orgId)),
    db.select({ value: count() }).from(orders).where(and(eq(orders.organizationId, orgId), eq(orders.status, "closed"))),
  ]);
  return [
    { label: "Cadastrar serviços e preços", href: "/app/servicos", done: serviceCount.value > 0 },
    { label: "Configurar horários da equipe", href: "/app/equipe", done: hoursCount.value > 0 },
    { label: "Compartilhar seu link de agendamento", href: "/app/configuracoes/agendamento", done: onlineCount.value > 0 },
    { label: "Abrir o caixa", href: "/app/caixa", done: cashCount.value > 0 },
    { label: "Registrar o primeiro atendimento", href: "/app/comandas", done: orderCount.value > 0 },
    { label: "Convidar a equipe", href: "/app/equipe", done: inviteCount.value > 0 || staffCount.value > 1 },
  ];
}

/** Painéis comuns ao Início da administração e da recepção. */
async function sidePanels(ctx: AppContext) {
  const baseUrl = await getBaseUrl();
  const orgId = ctx.organization.id;
  const [{ tomorrow }, birthdays, cash] = await Promise.all([reminderQueue(ctx, baseUrl), birthdaysThisWeek(orgId), cashSummary(orgId)]);
  const birthdayMessages = await messagesFor(ctx, baseUrl, "birthday", birthdays.filter((c) => !c.phone.startsWith("avulso-")));
  return { tomorrow, birthdays, birthdayMessages, cash };
}

export async function getAdminHome() {
  const ctx = await requireActionContext("dashboard.view", { read: true });
  if (ctx.role !== "admin") throw new ActionError("Você não tem permissão para fazer isso.", undefined, 403);
  const orgId = ctx.organization.id;
  const baseUrl = await getBaseUrl();
  const [{ kpis }, chairs, appts, radar, stock, charts, side] = await Promise.all([
    adminDashboard(ctx),
    chairsNow(orgId),
    todayAppointments(orgId),
    returnRadar(ctx),
    lowStock(orgId),
    dashboardCharts(orgId),
    sidePanels(ctx),
  ]);
  const [dueMsgs, goneMsgs] = await Promise.all([
    messagesFor(ctx, baseUrl, "time_to_return", radar.due),
    messagesFor(ctx, baseUrl, "missing_client", radar.gone),
  ]);
  return { kpis, chairs, appts, radar, dueMsgs, goneMsgs, stock, charts, ...side };
}

export async function getDeskHome() {
  const ctx = await requireActionContext("dashboard.view", { read: true });
  const orgId = ctx.organization.id;
  const [appts, counters, side] = await Promise.all([todayAppointments(orgId), deskCounters(orgId), sidePanels(ctx)]);
  return { appts, counters, ...side };
}

export async function getBarberHome() {
  const ctx = await requireActionContext("dashboard.view", { read: true });
  return { day: await barberDay(ctx) };
}
