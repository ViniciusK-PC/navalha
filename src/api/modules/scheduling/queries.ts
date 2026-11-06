import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, lt, or } from "drizzle-orm";
import { getDb } from "@/api/db";
import {
  appointmentEvents,
  appointments,
  appointmentServices,
  clients,
  clientSubscriptions,
  messageTemplates,
  openingHours,
  orders,
  services,
  staffMembers,
  staffTimeOff,
  staffWorkingHours,
  users,
  waitlistEntries,
} from "@/api/db/schema";
import type { AppContext } from "@/api/lib/auth/context";
import { formatDate, formatTime } from "@/shared/format";
import { canSeeClientContact } from "@/shared/permissions";
import { fillTemplate } from "@/shared/whatsapp";
import { zoned } from "@/api/modules/scheduling/availability";
import { manageToken } from "@/api/modules/scheduling/server";

export function addDays(date: string, days: number): string {
  return new Date(new Date(`${date}T12:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

/** Segunda-feira da semana da data. */
export function weekStart(date: string): string {
  const wd = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

export type AgendaAppointment = {
  id: string;
  staffMemberId: string;
  startsAt: string;
  endsAt: string;
  status: string;
  source: string;
  clientId: string;
  clientName: string;
  clientPhone: string | null;
  firstVisit: boolean;
  noShowCount: number;
  birthday: boolean;
  isSubscriber: boolean;
  services: string[];
  totalCents: number;
  notes: string | null;
  internalNotes: string | null;
  orderId: string | null;
};

export async function getAgendaData(ctx: AppContext, input: { date: string; view: "dia" | "semana"; staffId?: string }) {
  const db = await getDb();
  const orgId = ctx.organization.id;
  const ownOnly = ctx.role === "barber";

  const staff = await db
    .select({
      id: staffMembers.id,
      fullName: staffMembers.fullName,
      nickname: staffMembers.nickname,
      calendarColor: staffMembers.calendarColor,
      photoUrl: staffMembers.photoUrl,
    })
    .from(staffMembers)
    .where(
      and(
        eq(staffMembers.organizationId, orgId),
        eq(staffMembers.isBarber, true),
        eq(staffMembers.isActive, true),
        isNull(staffMembers.deletedAt),
        ...(ownOnly ? [eq(staffMembers.id, ctx.staffMember?.id ?? "00000000-0000-0000-0000-000000000000")] : []),
      ),
    )
    .orderBy(asc(staffMembers.sortOrder));

  const from = input.view === "semana" ? weekStart(input.date) : input.date;
  const days = input.view === "semana" ? Array.from({ length: 7 }, (_, i) => addDays(from, i)) : [input.date];
  const rangeStart = new Date(zoned(days[0], 0));
  const rangeEnd = new Date(zoned(days[days.length - 1], 24 * 60));
  const staffIds =
    input.view === "semana"
      ? [input.staffId && staff.some((s) => s.id === input.staffId) ? input.staffId : staff[0]?.id].filter(Boolean) as string[]
      : staff.map((s) => s.id);

  const [appts, hours, workHours, offs, waitlist, svcList] = await Promise.all([
    staffIds.length
      ? db
          .select({
            appointment: appointments,
            clientName: clients.fullName,
            clientPhone: clients.phoneWhatsapp,
            visits: clients.visitsCount,
            noShowCount: clients.noShowCount,
            birthDate: clients.birthDate,
            orderId: orders.id,
          })
          .from(appointments)
          .innerJoin(clients, eq(clients.id, appointments.clientId))
          .leftJoin(orders, and(eq(orders.appointmentId, appointments.id), eq(orders.status, "open")))
          .where(
            and(
              eq(appointments.organizationId, orgId),
              inArray(appointments.staffMemberId, staffIds),
              lt(appointments.startsAt, rangeEnd),
              gt(appointments.endsAt, rangeStart),
            ),
          )
          .orderBy(asc(appointments.startsAt))
      : Promise.resolve([]),
    db.select().from(openingHours).where(eq(openingHours.organizationId, orgId)),
    staffIds.length ? db.select().from(staffWorkingHours).where(inArray(staffWorkingHours.staffMemberId, staffIds)) : Promise.resolve([]),
    staffIds.length
      ? db
          .select()
          .from(staffTimeOff)
          .where(
            and(
              inArray(staffTimeOff.staffMemberId, staffIds),
              or(and(lt(staffTimeOff.startsAt, rangeEnd), gt(staffTimeOff.endsAt, rangeStart)), eq(staffTimeOff.recursWeekly, true)),
            ),
          )
      : Promise.resolve([]),
    db
      .select({ entry: waitlistEntries, clientName: clients.fullName, clientPhone: clients.phoneWhatsapp })
      .from(waitlistEntries)
      .innerJoin(clients, eq(clients.id, waitlistEntries.clientId))
      .where(and(eq(waitlistEntries.organizationId, orgId), inArray(waitlistEntries.date, days), eq(waitlistEntries.status, "waiting")))
      .orderBy(asc(waitlistEntries.createdAt)),
    db
      .select({ id: services.id, name: services.name, durationMin: services.durationMin, priceCents: services.priceCents })
      .from(services)
      .where(and(eq(services.organizationId, orgId), eq(services.isActive, true), isNull(services.deletedAt)))
      .orderBy(asc(services.sortOrder)),
  ]);

  const apptIds = appts.map((a) => a.appointment.id);
  const clientIds = [...new Set(appts.map((a) => a.appointment.clientId))];
  const [svcRows, subs] = await Promise.all([
    apptIds.length
      ? db
          .select({ appointmentId: appointmentServices.appointmentId, name: services.name, priceCents: appointmentServices.priceCents })
          .from(appointmentServices)
          .innerJoin(services, eq(services.id, appointmentServices.serviceId))
          .where(inArray(appointmentServices.appointmentId, apptIds))
      : Promise.resolve([]),
    clientIds.length
      ? db
          .select({ clientId: clientSubscriptions.clientId })
          .from(clientSubscriptions)
          .where(and(inArray(clientSubscriptions.clientId, clientIds), inArray(clientSubscriptions.status, ["active", "past_due"])))
      : Promise.resolve([]),
  ]);
  const subscribers = new Set(subs.map((s) => s.clientId));
  const showContact = canSeeClientContact(ctx.role, ctx.settings);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

  const list: AgendaAppointment[] = appts.map((a) => {
    const svc = svcRows.filter((s) => s.appointmentId === a.appointment.id);
    const md = a.birthDate?.slice(5);
    return {
      id: a.appointment.id,
      staffMemberId: a.appointment.staffMemberId,
      startsAt: a.appointment.startsAt.toISOString(),
      endsAt: a.appointment.endsAt.toISOString(),
      status: a.appointment.status,
      source: a.appointment.source,
      clientId: a.appointment.clientId,
      clientName: a.clientName,
      clientPhone: showContact ? a.clientPhone : null,
      firstVisit: a.visits === 0,
      noShowCount: a.noShowCount,
      birthday: !!md && days.some((d) => d.slice(5) === md) && today <= days[days.length - 1],
      isSubscriber: subscribers.has(a.appointment.clientId),
      services: svc.map((s) => s.name),
      totalCents: svc.reduce((n, s) => n + s.priceCents, 0),
      notes: a.appointment.notes,
      internalNotes: a.appointment.internalNotes,
      orderId: a.orderId,
    };
  });

  // Ausências (inclui bloqueios semanais projetados nos dias exibidos).
  const blocks = offs.flatMap((t) => {
    if (!t.recursWeekly) {
      return [{ id: t.id, staffMemberId: t.staffMemberId, startsAt: t.startsAt.toISOString(), endsAt: t.endsAt.toISOString(), reason: t.reason, note: t.note, weekly: false }];
    }
    const originDate = t.startsAt.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const originWd = new Date(`${originDate}T12:00:00Z`).getUTCDay();
    const startMin = toMin(formatTime(t.startsAt));
    const endMin = toMin(formatTime(t.endsAt));
    return days
      .filter((d) => d >= originDate && new Date(`${d}T12:00:00Z`).getUTCDay() === originWd)
      .map((d) => ({
        id: t.id,
        staffMemberId: t.staffMemberId,
        startsAt: new Date(zoned(d, startMin)).toISOString(),
        endsAt: new Date(zoned(d, endMin)).toISOString(),
        reason: t.reason,
        note: t.note,
        weekly: true,
      }));
  });

  return {
    staff,
    staffIds,
    days,
    appointments: list,
    blocks,
    openingHours: hours.map((h) => ({ weekday: h.weekday, startTime: h.startTime.slice(0, 5), endTime: h.endTime.slice(0, 5) })),
    workingHours: workHours.map((h) => ({ staffMemberId: h.staffMemberId, weekday: h.weekday, startTime: h.startTime.slice(0, 5), endTime: h.endTime.slice(0, 5) })),
    waitlist: waitlist.map((w) => ({
      id: w.entry.id,
      date: w.entry.date,
      period: w.entry.period,
      clientId: w.entry.clientId,
      clientName: w.clientName,
      clientPhone: showContact ? w.clientPhone : null,
      notes: w.entry.notes,
      serviceIds: w.entry.serviceIds,
    })),
    services: svcList,
  };
}

function toMin(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Detalhes para a janela do agendamento: histórico de alterações e mensagens prontas. */
export async function getAppointmentDetail(ctx: AppContext, appointmentId: string, baseUrl: string) {
  const db = await getDb();
  const orgId = ctx.organization.id;
  const [row] = await db
    .select({ appointment: appointments, client: clients, staffName: staffMembers.fullName, staffNickname: staffMembers.nickname })
    .from(appointments)
    .innerJoin(clients, eq(clients.id, appointments.clientId))
    .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
    .where(and(eq(appointments.id, appointmentId), eq(appointments.organizationId, orgId)));
  if (!row) return null;
  if (ctx.role === "barber" && row.appointment.staffMemberId !== ctx.staffMember?.id) return null;

  const [events, svc, templates] = await Promise.all([
    db
      .select({ event: appointmentEvents, actorName: users.fullName })
      .from(appointmentEvents)
      .leftJoin(users, eq(users.id, appointmentEvents.actorId))
      .where(eq(appointmentEvents.appointmentId, appointmentId))
      .orderBy(desc(appointmentEvents.createdAt)),
    db
      .select({ name: services.name })
      .from(appointmentServices)
      .innerJoin(services, eq(services.id, appointmentServices.serviceId))
      .where(eq(appointmentServices.appointmentId, appointmentId)),
    db
      .select()
      .from(messageTemplates)
      .where(and(eq(messageTemplates.organizationId, orgId), inArray(messageTemplates.key, ["confirmation", "reminder_day_before", "reminder_same_day", "no_show"]))),
  ]);

  const manageUrl = `${baseUrl}/a/${manageToken(appointmentId)}`;
  const vars = {
    primeiro_nome: row.client.fullName.split(" ")[0],
    nome: row.client.fullName,
    barbearia: ctx.organization.name,
    barbeiro: row.staffNickname || row.staffName.split(" ")[0],
    servicos: svc.map((s) => s.name).join(" + "),
    data: formatDate(row.appointment.startsAt),
    hora: formatTime(row.appointment.startsAt),
    link_gerenciar: manageUrl,
    link_agendamento: `${baseUrl}/b/${ctx.organization.slug}`,
  };
  const message = (key: string) => {
    const t = templates.find((x) => x.key === key && x.isActive);
    return t ? fillTemplate(t.body, vars) : null;
  };

  return {
    manageUrl,
    canContact: canSeeClientContact(ctx.role, ctx.settings),
    phone: row.client.phoneWhatsapp,
    messages: {
      confirmation: message("confirmation"),
      reminderDayBefore: message("reminder_day_before"),
      reminderSameDay: message("reminder_same_day"),
      noShow: message("no_show"),
    },
    events: events.map((e) => ({
      id: e.event.id,
      action: e.event.action,
      fromStatus: e.event.fromStatus,
      toStatus: e.event.toStatus,
      actorName: e.actorName ?? (e.event.actorType === "client" ? "Cliente" : "Sistema"),
      createdAt: e.event.createdAt.toISOString(),
      metadata: e.event.metadata,
    })),
  };
}
