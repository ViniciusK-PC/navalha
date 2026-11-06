import "server-only";
import { and, asc, eq, gt, inArray, isNull, lt, notInArray, or } from "drizzle-orm";
import { ActionError, isExclusionViolation } from "@/api/lib/actions";
import { getDb, type Db, type Tx } from "@/api/db";
import {
  appointmentEvents,
  appointments,
  appointmentServices,
  closedDates,
  openingHours,
  organizationSettings,
  services,
  staffMembers,
  staffServices,
  staffTimeOff,
  staffWorkingHours,
  waitlistEntries,
} from "@/api/db/schema";
import { formatDateTime, formatTime } from "@/shared/format";
import { notifyRoles } from "@/api/lib/notify";
import { signId } from "@/api/lib/signing";
import { computeSlots, weekdayOf, zoned, type Busy, type Slot } from "@/api/modules/scheduling/availability";

export const ACTIVE_STATUSES = ["scheduled", "confirmed", "arrived", "in_progress", "completed"] as const;

export type StaffQuote = { staffMemberId: string; durationMin: number; priceCents: number };

/** Profissionais que realizam TODOS os serviços escolhidos, com duração e preço totais de cada um. */
export async function quoteStaff(
  db: Db | Tx,
  organizationId: string,
  serviceIds: string[],
  options: { staffMemberId?: string | null; onlineOnly?: boolean } = {},
): Promise<StaffQuote[]> {
  if (!serviceIds.length) return [];
  const svc = await db
    .select()
    .from(services)
    .where(
      and(
        eq(services.organizationId, organizationId),
        inArray(services.id, serviceIds),
        eq(services.isActive, true),
        isNull(services.deletedAt),
        ...(options.onlineOnly ? [eq(services.onlineBooking, true)] : []),
      ),
    );
  if (svc.length !== new Set(serviceIds).size) return [];

  const staff = await db
    .select()
    .from(staffMembers)
    .where(
      and(
        eq(staffMembers.organizationId, organizationId),
        eq(staffMembers.isActive, true),
        eq(staffMembers.isBarber, true),
        isNull(staffMembers.deletedAt),
        ...(options.onlineOnly ? [eq(staffMembers.acceptsOnlineBooking, true)] : []),
        ...(options.staffMemberId ? [eq(staffMembers.id, options.staffMemberId)] : []),
      ),
    )
    .orderBy(asc(staffMembers.sortOrder));
  if (!staff.length) return [];

  const links = await db
    .select()
    .from(staffServices)
    .where(and(inArray(staffServices.staffMemberId, staff.map((s) => s.id)), inArray(staffServices.serviceId, serviceIds)));

  return staff.flatMap((s) => {
    const mine = links.filter((l) => l.staffMemberId === s.id);
    if (mine.length !== svc.length) return [];
    let durationMin = 0;
    let priceCents = 0;
    for (const service of svc) {
      const link = mine.find((l) => l.serviceId === service.id);
      durationMin += link?.durationMin ?? service.durationMin;
      priceCents += link?.priceCents ?? service.priceCents;
    }
    return [{ staffMemberId: s.id, durationMin, priceCents }];
  });
}

/** Ocupação (agendamentos + ausências) dos profissionais no intervalo. */
export async function loadBusy(
  db: Db | Tx,
  staffIds: string[],
  from: number,
  to: number,
  date?: string,
): Promise<Map<string, Busy[]>> {
  const map = new Map<string, Busy[]>(staffIds.map((id) => [id, []]));
  if (!staffIds.length) return map;
  const fromDate = new Date(from);
  const toDate = new Date(to);

  const [appts, offs] = await Promise.all([
    db
      .select({ staffMemberId: appointments.staffMemberId, startsAt: appointments.startsAt, endsAt: appointments.endsAt })
      .from(appointments)
      .where(
        and(
          inArray(appointments.staffMemberId, staffIds),
          notInArray(appointments.status, ["cancelled", "no_show"]),
          lt(appointments.startsAt, toDate),
          gt(appointments.endsAt, fromDate),
        ),
      ),
    db
      .select()
      .from(staffTimeOff)
      .where(
        and(
          inArray(staffTimeOff.staffMemberId, staffIds),
          or(and(lt(staffTimeOff.startsAt, toDate), gt(staffTimeOff.endsAt, fromDate)), eq(staffTimeOff.recursWeekly, true)),
        ),
      ),
  ]);

  for (const a of appts) map.get(a.staffMemberId)?.push({ start: a.startsAt.getTime(), end: a.endsAt.getTime() });
  for (const t of offs) {
    if (!t.recursWeekly) {
      map.get(t.staffMemberId)?.push({ start: t.startsAt.getTime(), end: t.endsAt.getTime() });
      continue;
    }
    // Bloqueio semanal: repete no mesmo dia da semana, a partir da data de criação.
    if (!date || t.startsAt.getTime() > to) continue;
    const startMin = minutesOfDay(t.startsAt);
    const endMin = minutesOfDay(t.endsAt);
    if (weekdayOf(dateOf(t.startsAt)) === weekdayOf(date) && endMin > startMin) {
      map.get(t.staffMemberId)?.push({ start: zoned(date, startMin), end: zoned(date, endMin) });
    }
  }
  return map;
}

function dateOf(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function minutesOfDay(d: Date): number {
  const [h, m] = d.toLocaleTimeString("en-GB", { timeZone: "America/Sao_Paulo", hour12: false }).split(":").map(Number);
  return h * 60 + m;
}

export type DayAvailability = { slots: Slot[]; quotes: StaffQuote[] };

/** Horários livres de um dia para os serviços escolhidos. */
export async function dayAvailability(
  db: Db | Tx,
  organizationId: string,
  input: { date: string; serviceIds: string[]; staffMemberId?: string | null; online: boolean; ignoreAppointmentId?: string },
): Promise<DayAvailability> {
  const [settings] = await db
    .select()
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, organizationId));
  const quotes = await quoteStaff(db, organizationId, input.serviceIds, {
    staffMemberId: input.staffMemberId,
    onlineOnly: input.online,
  });
  if (!settings || !quotes.length) return { slots: [], quotes };

  const today = dateOf(new Date());
  if (input.online) {
    const max = new Date(Date.now() + settings.maxAdvanceDays * 86_400_000);
    if (input.date < today || input.date > dateOf(max)) return { slots: [], quotes };
  }

  const staffIds = quotes.map((q) => q.staffMemberId);
  const dayStart = zoned(input.date, 0);
  const dayEnd = zoned(input.date, 24 * 60);
  const [hours, opening, [closed], busy] = await Promise.all([
    db.select().from(staffWorkingHours).where(inArray(staffWorkingHours.staffMemberId, staffIds)),
    db.select().from(openingHours).where(eq(openingHours.organizationId, organizationId)),
    db
      .select()
      .from(closedDates)
      .where(and(eq(closedDates.organizationId, organizationId), eq(closedDates.date, input.date))),
    loadBusyExcluding(db, staffIds, dayStart, dayEnd, input.date, input.ignoreAppointmentId),
  ]);

  const earliest = input.online ? Date.now() + settings.minAdvanceMin * 60_000 : input.date === today ? Date.now() - 15 * 60_000 : 0;

  const slots = computeSlots({
    date: input.date,
    openingHours: opening,
    closed: !!closed,
    slotIntervalMin: settings.slotIntervalMin,
    bufferMin: settings.bufferMin,
    earliest,
    staff: quotes.map((q) => ({
      staffMemberId: q.staffMemberId,
      workingHours: hours.filter((h) => h.staffMemberId === q.staffMemberId),
      durationMin: q.durationMin,
      busy: busy.get(q.staffMemberId) ?? [],
    })),
  });
  return { slots, quotes };
}

async function loadBusyExcluding(
  db: Db | Tx,
  staffIds: string[],
  from: number,
  to: number,
  date: string,
  ignoreAppointmentId?: string,
) {
  const map = await loadBusy(db, staffIds, from, to, date);
  if (!ignoreAppointmentId) return map;
  const [appt] = await db
    .select({ staffMemberId: appointments.staffMemberId, startsAt: appointments.startsAt, endsAt: appointments.endsAt })
    .from(appointments)
    .where(eq(appointments.id, ignoreAppointmentId));
  if (appt) {
    const list = map.get(appt.staffMemberId);
    if (list) {
      const i = list.findIndex((b) => b.start === appt.startsAt.getTime() && b.end === appt.endsAt.getTime());
      if (i >= 0) list.splice(i, 1);
    }
  }
  return map;
}

type CreateInput = {
  organizationId: string;
  clientId: string;
  staffMemberId: string;
  startsAt: Date;
  serviceIds: string[];
  source: "online" | "internal" | "walk_in" | "portal";
  status?: "scheduled" | "confirmed" | "in_progress";
  notes?: string | null;
  internalNotes?: string | null;
  createdBy: string | null;
  actorType: "staff" | "client" | "system";
  durationOverrideMin?: number | null;
};

/** Cria o agendamento com os serviços (preço/duração do profissional). A trava do banco impede sobreposição. */
export async function createAppointmentTx(tx: Tx, input: CreateInput) {
  const [quote] = await quoteStaff(tx, input.organizationId, input.serviceIds, { staffMemberId: input.staffMemberId });
  if (!quote) throw new ActionError("Este profissional não realiza todos os serviços escolhidos.");

  const durationMin = input.durationOverrideMin ?? quote.durationMin;
  const endsAt = new Date(input.startsAt.getTime() + durationMin * 60_000);
  await assertNoTimeOff(tx, input.staffMemberId, input.startsAt, endsAt);

  const svc = await tx.select().from(services).where(inArray(services.id, input.serviceIds));
  const links = await tx
    .select()
    .from(staffServices)
    .where(and(eq(staffServices.staffMemberId, input.staffMemberId), inArray(staffServices.serviceId, input.serviceIds)));

  let appointment: typeof appointments.$inferSelect;
  try {
    [appointment] = await tx
      .insert(appointments)
      .values({
        organizationId: input.organizationId,
        clientId: input.clientId,
        staffMemberId: input.staffMemberId,
        startsAt: input.startsAt,
        endsAt,
        status: input.status ?? "scheduled",
        source: input.source,
        notes: input.notes ?? null,
        internalNotes: input.internalNotes ?? null,
        confirmedAt: input.status === "confirmed" ? new Date() : null,
        createdBy: input.createdBy,
      })
      .returning();
  } catch (error) {
    if (isExclusionViolation(error)) throw new ActionError("Esse horário não está mais disponível. Escolha outro.");
    throw error;
  }

  await tx.insert(appointmentServices).values(
    input.serviceIds.map((serviceId, i) => {
      const s = svc.find((x) => x.id === serviceId)!;
      const link = links.find((l) => l.serviceId === serviceId);
      return {
        appointmentId: appointment.id,
        serviceId,
        priceCents: link?.priceCents ?? s.priceCents,
        durationMin: link?.durationMin ?? s.durationMin,
        sortOrder: i,
      };
    }),
  );
  await tx.insert(appointmentEvents).values({
    organizationId: input.organizationId,
    appointmentId: appointment.id,
    action: "created",
    toStatus: appointment.status,
    actorId: input.createdBy,
    actorType: input.actorType,
    metadata: { source: input.source },
  });
  return appointment;
}

export async function assertNoTimeOff(db: Db | Tx, staffMemberId: string, startsAt: Date, endsAt: Date) {
  const [single] = await db
    .select({ id: staffTimeOff.id })
    .from(staffTimeOff)
    .where(and(eq(staffTimeOff.staffMemberId, staffMemberId), lt(staffTimeOff.startsAt, endsAt), gt(staffTimeOff.endsAt, startsAt)))
    .limit(1);
  if (single || (await hasWeeklyBlock(db, staffMemberId, startsAt, endsAt))) {
    throw new ActionError("O profissional está ausente neste horário (folga, férias ou bloqueio).");
  }
}

async function hasWeeklyBlock(db: Db | Tx, staffMemberId: string, startsAt: Date, endsAt: Date): Promise<boolean> {
  const date = dateOf(startsAt);
  const rows = await db
    .select()
    .from(staffTimeOff)
    .where(and(eq(staffTimeOff.staffMemberId, staffMemberId), eq(staffTimeOff.recursWeekly, true)));
  return rows.some((t) => {
    if (t.startsAt.getTime() > endsAt.getTime()) return false;
    if (weekdayOf(dateOf(t.startsAt)) !== weekdayOf(date)) return false;
    const s = zoned(date, minutesOfDay(t.startsAt));
    const e = zoned(date, minutesOfDay(t.endsAt));
    return startsAt.getTime() < e && endsAt.getTime() > s;
  });
}

export function manageToken(appointmentId: string): string {
  return signId("manage", appointmentId);
}

export function reviewToken(appointmentId: string): string {
  return signId("review", appointmentId);
}

export async function logEvent(
  db: Db | Tx,
  input: {
    organizationId: string;
    appointmentId: string;
    action: string;
    fromStatus?: (typeof appointments.$inferSelect)["status"] | null;
    toStatus?: (typeof appointments.$inferSelect)["status"] | null;
    actorId: string | null;
    actorType: "staff" | "client" | "system";
    metadata?: Record<string, unknown>;
  },
) {
  await db.insert(appointmentEvents).values({
    organizationId: input.organizationId,
    appointmentId: input.appointmentId,
    action: input.action,
    fromStatus: input.fromStatus ?? null,
    toStatus: input.toStatus ?? null,
    actorId: input.actorId,
    actorType: input.actorType,
    metadata: input.metadata ?? {},
  });
}

/** Avisa a recepção quando um horário libera e há gente na lista de espera daquele dia. */
export async function notifyWaitlist(organizationId: string, freed: { date: string; startsAt: Date }) {
  const db = await getDb();
  const hour = Number(formatTime(freed.startsAt).slice(0, 2));
  const period = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const waiting = await db
    .select({ id: waitlistEntries.id, period: waitlistEntries.period })
    .from(waitlistEntries)
    .where(
      and(eq(waitlistEntries.organizationId, organizationId), eq(waitlistEntries.date, freed.date), eq(waitlistEntries.status, "waiting")),
    );
  const matches = waiting.filter((w) => w.period === "any" || w.period === period);
  if (!matches.length) return;
  await notifyRoles(db, organizationId, ["admin", "receptionist"], {
    type: "waitlist_slot",
    title: `Horário liberado: ${formatDateTime(freed.startsAt)}`,
    body: `${matches.length} ${matches.length === 1 ? "cliente aguarda" : "clientes aguardam"} na lista de espera deste dia.`,
    link: `/app/agenda?data=${freed.date}&espera=1`,
  });
}

