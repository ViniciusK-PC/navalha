import { and, count, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { ActionError, isExclusionViolation, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext, type AppContext } from "@/api/lib/auth/context";
import { getDb, type Tx } from "@/api/db";
import {
  appointments,
  appointmentServices,
  clientNotes,
  clients,
  services,
  staffMembers,
  staffTimeOff,
  waitlistEntries,
} from "@/api/db/schema";
import { can, canBlockOwnTime } from "@/shared/permissions";
import { toISODate, zonedDateTime } from "@/shared/time";
import { getBaseUrl } from "@/api/lib/url";
import {
  appointmentSchema,
  blockSchema,
  rescheduleSchema,
  statusSchema,
  waitlistSchema,
  type AppointmentInput,
  type BlockInput,
  type RescheduleInput,
  type StatusInput,
  type WaitlistInput,
} from "@/shared/schemas/scheduling";
import { assertNoTimeOff, createAppointmentTx, dayAvailability, logEvent, manageToken, notifyWaitlist, quoteStaff } from "@/api/modules/scheduling/server";

/** Recepção e administração mexem em qualquer agenda; barbeiro só na própria. */
function assertCanManage(ctx: AppContext, staffMemberId: string) {
  if (can(ctx.role, "agenda.manage_all")) return;
  if (can(ctx.role, "agenda.manage_own") && ctx.staffMember?.id === staffMemberId) return;
  throw new ActionError("Você só pode alterar a sua própria agenda.");
}

async function ownAppointment(tx: Tx, orgId: string, id: string) {
  const [a] = await tx
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, id), eq(appointments.organizationId, orgId)));
  if (!a) throw new ActionError("Agendamento não encontrado.");
  return a;
}

export async function getSlots(input: { date: string; serviceIds: string[]; staffMemberId?: string | null; ignoreAppointmentId?: string }) {
  const ctx = await requireActionContext("agenda.view", { read: true });
  const db = await getDb();
  const result = await dayAvailability(db, ctx.organization.id, {
    date: input.date,
    serviceIds: input.serviceIds,
    staffMemberId: input.staffMemberId,
    online: false,
    ignoreAppointmentId: input.ignoreAppointmentId,
  });
  return result.slots.map((s) => ({ time: s.time, staffIds: s.staffIds }));
}

/** Próximos encaixes livres (hoje e próximos dias) para os serviços escolhidos. */
export async function findGaps(input: { serviceIds: string[]; fromDate: string; days?: number }) {
  const ctx = await requireActionContext("agenda.view", { read: true });
  const db = await getDb();
  const out: { date: string; time: string; staffIds: string[] }[] = [];
  const start = new Date(`${input.fromDate}T12:00:00Z`);
  for (let i = 0; i < (input.days ?? 7) && out.length < 12; i++) {
    const date = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    const { slots } = await dayAvailability(db, ctx.organization.id, { date, serviceIds: input.serviceIds, online: false });
    for (const s of slots) {
      if (out.length >= 12) break;
      out.push({ date, time: s.time, staffIds: s.staffIds });
    }
  }
  return out;
}

export async function createAppointment(input: AppointmentInput): Promise<ActionResult<{ id: string; manageUrl: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("agenda.manage_own");
    const data = parseInput(appointmentSchema, input);
    assertCanManage(ctx, data.staffMemberId);
    const orgId = ctx.organization.id;
    const db = await getDb();

    const appt = await db.transaction(async (tx) => {
      const [client] = await tx
        .select({ id: clients.id })
        .from(clients)
        .where(and(eq(clients.id, data.clientId), eq(clients.organizationId, orgId), isNull(clients.deletedAt)));
      if (!client) throw new ActionError("Cliente não encontrado.");
      const created = await createAppointmentTx(tx, {
        organizationId: orgId,
        clientId: data.clientId,
        staffMemberId: data.staffMemberId,
        startsAt: zonedDateTime(data.date, data.time),
        serviceIds: data.serviceIds,
        source: "internal",
        status: data.confirmed ? "confirmed" : "scheduled",
        notes: data.notes || null,
        internalNotes: data.internalNotes || null,
        createdBy: ctx.user.id,
        actorType: "staff",
        durationOverrideMin: data.durationMin === "" || data.durationMin === undefined ? null : data.durationMin,
      });
      await tx
        .update(waitlistEntries)
        .set({ status: "booked" })
        .where(and(eq(waitlistEntries.clientId, data.clientId), eq(waitlistEntries.date, data.date), eq(waitlistEntries.status, "waiting")));
      return created;
    });

    return { id: appt.id, manageUrl: `${await getBaseUrl()}/a/${manageToken(appt.id)}` };
  }, "Agendamento criado.");
}

export async function rescheduleAppointment(input: RescheduleInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("agenda.manage_own");
    const data = parseInput(rescheduleSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    await db.transaction(async (tx) => {
      const appt = await ownAppointment(tx, orgId, data.appointmentId);
      assertCanManage(ctx, appt.staffMemberId);
      assertCanManage(ctx, data.staffMemberId);
      if (["completed", "cancelled", "no_show"].includes(appt.status)) {
        throw new ActionError("Este agendamento não pode mais ser reagendado.");
      }
      const startsAt = zonedDateTime(data.date, data.time);
      let endsAt = new Date(startsAt.getTime() + (appt.endsAt.getTime() - appt.startsAt.getTime()));

      if (data.staffMemberId !== appt.staffMemberId) {
        // Outro profissional: precisa realizar os mesmos serviços (com a duração dele).
        const svcIds = (await tx.select({ id: appointmentServices.serviceId }).from(appointmentServices).where(eq(appointmentServices.appointmentId, appt.id))).map((s) => s.id);
        const [quote] = await quoteStaff(tx, orgId, svcIds, { staffMemberId: data.staffMemberId });
        if (!quote) throw new ActionError("Este profissional não realiza todos os serviços deste agendamento.");
        endsAt = new Date(startsAt.getTime() + quote.durationMin * 60_000);
      }
      await assertNoTimeOff(tx, data.staffMemberId, startsAt, endsAt);
      try {
        await tx
          .update(appointments)
          .set({ startsAt, endsAt, staffMemberId: data.staffMemberId, reminderSentAt: null })
          .where(eq(appointments.id, appt.id));
      } catch (error) {
        if (isExclusionViolation(error)) throw new ActionError("Esse horário já está ocupado. Escolha outro.");
        throw error;
      }
      await logEvent(tx, {
        organizationId: orgId,
        appointmentId: appt.id,
        action: "rescheduled",
        actorId: ctx.user.id,
        actorType: "staff",
        metadata: { from: appt.startsAt.toISOString(), to: startsAt.toISOString(), staffMemberId: data.staffMemberId },
      });
    });
    return undefined;
  }, "Agendamento reagendado.");
}

const ALLOWED: Record<string, string[]> = {
  scheduled: ["confirmed", "arrived", "in_progress", "no_show", "cancelled"],
  confirmed: ["scheduled", "arrived", "in_progress", "no_show", "cancelled"],
  arrived: ["in_progress", "no_show", "cancelled", "confirmed"],
  in_progress: ["arrived", "cancelled"],
  no_show: ["scheduled"],
  cancelled: ["scheduled"],
  completed: [],
};

export async function updateAppointmentStatus(input: StatusInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("agenda.manage_own");
    const data = parseInput(statusSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    let freed: { date: string; startsAt: Date } | null = null;

    await db.transaction(async (tx) => {
      const appt = await ownAppointment(tx, orgId, data.appointmentId);
      assertCanManage(ctx, appt.staffMemberId);
      if (!ALLOWED[appt.status]?.includes(data.status)) {
        throw new ActionError("Não é possível mudar para esse status agora.");
      }
      if (data.status === "cancelled" && !data.reason) {
        throw new ActionError("Informe o motivo do cancelamento.", { reason: "Informe o motivo." });
      }

      try {
        await tx
          .update(appointments)
          .set({
            status: data.status,
            confirmedAt: data.status === "confirmed" ? new Date() : appt.confirmedAt,
            cancelReason: data.status === "cancelled" ? data.reason || null : null,
            cancelledBy: data.status === "cancelled" ? "staff" : null,
          })
          .where(eq(appointments.id, appt.id));
      } catch (error) {
        // Reativar um cancelado/falta pode bater com outro agendamento no mesmo horário.
        if (isExclusionViolation(error)) throw new ActionError("Esse horário já foi ocupado por outro agendamento.");
        throw error;
      }

      if (data.status === "no_show") {
        const [client] = await tx
          .update(clients)
          .set({ noShowCount: sql`${clients.noShowCount} + 1` })
          .where(eq(clients.id, appt.clientId))
          .returning({ id: clients.id });
        const [{ recent }] = await tx
          .select({ recent: count() })
          .from(appointments)
          .where(
            and(
              eq(appointments.clientId, client.id),
              eq(appointments.status, "no_show"),
              gte(appointments.startsAt, new Date(Date.now() - 90 * 86_400_000)),
            ),
          );
        if (recent >= ctx.settings.blockAfterNoShows) {
          await tx.update(clients).set({ onlineBookingBlocked: true }).where(eq(clients.id, client.id));
          await tx.insert(clientNotes).values({
            organizationId: orgId,
            clientId: client.id,
            type: "system",
            content: `Agendamento online bloqueado automaticamente após ${recent} faltas em 90 dias.`,
          });
        }
      }
      if (appt.status === "no_show" && data.status === "scheduled") {
        await tx.update(clients).set({ noShowCount: sql`greatest(${clients.noShowCount} - 1, 0)` }).where(eq(clients.id, appt.clientId));
      }
      if (data.status === "cancelled" || data.status === "no_show") {
        freed = { date: toISODate(appt.startsAt), startsAt: appt.startsAt };
      }

      await logEvent(tx, {
        organizationId: orgId,
        appointmentId: appt.id,
        action: "status_changed",
        fromStatus: appt.status,
        toStatus: data.status,
        actorId: ctx.user.id,
        actorType: "staff",
        metadata: data.reason ? { reason: data.reason } : {},
      });
    });

    if (freed) await notifyWaitlist(orgId, freed);
    return undefined;
  }, input.status === "cancelled" ? "Agendamento cancelado." : input.status === "no_show" ? "Falta registrada." : "Status atualizado.");
}

export async function blockTime(input: BlockInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("agenda.manage_own");
    const data = parseInput(blockSchema, input);
    assertCanManage(ctx, data.staffMemberId);
    if (!canBlockOwnTime(ctx.role, ctx.settings)) throw new ActionError("Bloqueios de horário estão desativados para barbeiros.");
    const orgId = ctx.organization.id;
    const db = await getDb();
    const startsAt = zonedDateTime(data.date, data.start);
    const endsAt = zonedDateTime(data.date, data.end);
    await db.transaction(async (tx) => {
      const [staff] = await tx
        .select({ id: staffMembers.id })
        .from(staffMembers)
        .where(and(eq(staffMembers.id, data.staffMemberId), eq(staffMembers.organizationId, orgId)));
      if (!staff) throw new ActionError("Profissional não encontrado.");
      const [conflict] = await tx
        .select({ id: appointments.id })
        .from(appointments)
        .where(
          and(
            eq(appointments.staffMemberId, data.staffMemberId),
            sql`${appointments.status} not in ('cancelled','no_show')`,
            sql`tstzrange(${appointments.startsAt}, ${appointments.endsAt}) && tstzrange(${startsAt.toISOString()}::timestamptz, ${endsAt.toISOString()}::timestamptz)`,
          ),
        )
        .limit(1);
      if (conflict) throw new ActionError("Já existe agendamento nesse intervalo. Reagende-o antes de bloquear.");
      await tx.insert(staffTimeOff).values({
        organizationId: orgId,
        staffMemberId: data.staffMemberId,
        startsAt,
        endsAt,
        reason: data.reason,
        note: data.note || null,
        recursWeekly: data.recursWeekly,
        createdBy: ctx.user.id,
      });
    });
    return undefined;
  }, "Horário bloqueado.");
}

export async function removeBlock(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("agenda.manage_own");
    const db = await getDb();
    const [block] = await db
      .select()
      .from(staffTimeOff)
      .where(and(eq(staffTimeOff.id, id), eq(staffTimeOff.organizationId, ctx.organization.id)));
    if (!block) throw new ActionError("Bloqueio não encontrado.");
    assertCanManage(ctx, block.staffMemberId);
    await db.delete(staffTimeOff).where(eq(staffTimeOff.id, id));
    return undefined;
  }, "Bloqueio removido.");
}

export async function addToWaitlist(input: WaitlistInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("agenda.manage_all");
    const data = parseInput(waitlistSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    const [client] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, data.clientId), eq(clients.organizationId, orgId)));
    if (!client) throw new ActionError("Cliente não encontrado.");
    if (data.serviceIds.length) {
      const valid = await db
        .select({ id: services.id })
        .from(services)
        .where(and(eq(services.organizationId, orgId), inArray(services.id, data.serviceIds)));
      if (valid.length !== data.serviceIds.length) throw new ActionError("Serviço inválido.");
    }
    await db.insert(waitlistEntries).values({
      organizationId: orgId,
      clientId: data.clientId,
      date: data.date,
      period: data.period,
      serviceIds: data.serviceIds,
      preferredStaffId: data.preferredStaffId || null,
      notes: data.notes || null,
    });
    return undefined;
  }, "Cliente adicionado à lista de espera.");
}

export async function removeFromWaitlist(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("agenda.manage_all");
    const db = await getDb();
    await db
      .update(waitlistEntries)
      .set({ status: "removed" })
      .where(and(eq(waitlistEntries.id, id), eq(waitlistEntries.organizationId, ctx.organization.id)));
    return undefined;
  }, "Removido da lista de espera.");
}

/** Registra no histórico do agendamento que a mensagem foi aberta no WhatsApp. */
export async function logReminder(appointmentId: string): Promise<void> {
  const ctx = await requireActionContext("agenda.view");
  const db = await getDb();
  await db
    .update(appointments)
    .set({ reminderSentAt: new Date() })
    .where(and(eq(appointments.id, appointmentId), eq(appointments.organizationId, ctx.organization.id)));
  await audit(db, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "appointment", entityId: appointmentId, action: "reminder_opened" });
}

export async function loadAppointmentDetail(appointmentId: string) {
  const ctx = await requireActionContext("agenda.view", { read: true });
  const { getAppointmentDetail } = await import("@/api/modules/scheduling/queries");
  return getAppointmentDetail(ctx, appointmentId, await getBaseUrl());
}

/** Horários livres para reagendar (usa os serviços do próprio agendamento). */
export async function getRescheduleSlots(input: { appointmentId: string; date: string; staffMemberId: string }) {
  const ctx = await requireActionContext("agenda.view", { read: true });
  const db = await getDb();
  const [appt] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.id, input.appointmentId), eq(appointments.organizationId, ctx.organization.id)));
  if (!appt) return [];
  const serviceIds = (
    await db.select({ id: appointmentServices.serviceId }).from(appointmentServices).where(eq(appointmentServices.appointmentId, appt.id))
  ).map((s) => s.id);
  const { slots } = await dayAvailability(db, ctx.organization.id, {
    date: input.date,
    serviceIds,
    staffMemberId: input.staffMemberId,
    online: false,
    ignoreAppointmentId: appt.id,
  });
  return slots.map((s) => s.time);
}
