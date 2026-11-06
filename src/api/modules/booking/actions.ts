import { and, count, eq, gt, inArray, isNull, lt, notInArray } from "drizzle-orm";
import { getClientIp } from "@/api/http/request-context";
import { ActionError, isExclusionViolation, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { getSessionUser } from "@/api/lib/auth/session";
import { getDb, type Tx } from "@/api/db";
import {
  appointments,
  appointmentServices,
  clients,
  organizationSettings,
  reviews,
  services,
  staffMembers,
  subscriptionPlans,
  subscriptionRequests,
  waitlistEntries,
} from "@/api/db/schema";
import { formatDate, formatTime } from "@/shared/format";
import { notifyRoles, notifyStaffAndDesk } from "@/api/lib/notify";
import { rateLimit } from "@/api/lib/rate-limit";
import { verifySignedId } from "@/api/lib/signing";
import { zonedDateTime } from "@/shared/time";
import { normalizeWhatsapp } from "@/shared/validators";
import { buildSearchText } from "@/api/modules/clients/search-text";
import { assertNoTimeOff, createAppointmentTx, dayAvailability, logEvent, manageToken, notifyWaitlist } from "@/api/modules/scheduling/server";
import { findPublicOrganization } from "@/api/modules/booking/queries";
import {
  publicBookingSchema,
  publicWaitlistSchema,
  reviewSchema,
  subscriptionRequestSchema,
  type PublicBookingInput,
  type PublicWaitlistInput,
  type ReviewInput,
  type SubscriptionRequestInput,
} from "@/shared/schemas/booking";

const ip = async () => getClientIp();

async function onlineOrg(slug: string) {
  const found = await findPublicOrganization(slug);
  if (!found || !found.settings.onlineBookingEnabled) throw new ActionError("O agendamento online desta barbearia está indisponível.");
  return found;
}

export async function getPublicSlots(input: { slug: string; serviceIds: string[]; staffMemberId: string | null; date: string }) {
  if (!await rateLimit(`slots:${await ip()}`, 240, 10 * 60 * 1000)) return { slots: [], error: "Muitas consultas. Aguarde um pouco." };
  const found = await findPublicOrganization(input.slug);
  if (!found || !found.settings.onlineBookingEnabled || !input.serviceIds.length) return { slots: [] };
  const db = await getDb();
  const { slots, quotes } = await dayAvailability(db, found.org.id, {
    date: input.date,
    serviceIds: input.serviceIds.slice(0, 5),
    staffMemberId: input.staffMemberId,
    online: true,
  });
  return {
    slots: slots.map((s) => ({ time: s.time, staffIds: s.staffIds })),
    quotes: quotes.map((q) => ({ staffMemberId: q.staffMemberId, durationMin: q.durationMin, priceCents: q.priceCents })),
  };
}

/** Primeiro dia com horário livre a partir de uma data (para "Ver próximo dia disponível"). */
export async function getNextAvailableDate(input: { slug: string; serviceIds: string[]; staffMemberId: string | null; fromDate: string }) {
  if (!await rateLimit(`next:${await ip()}`, 60, 10 * 60 * 1000)) return null;
  const found = await findPublicOrganization(input.slug);
  if (!found || !input.serviceIds.length) return null;
  const db = await getDb();
  for (let i = 1; i <= found.settings.maxAdvanceDays; i++) {
    const date = new Date(new Date(`${input.fromDate}T12:00:00Z`).getTime() + i * 86_400_000).toISOString().slice(0, 10);
    const { slots } = await dayAvailability(db, found.org.id, {
      date,
      serviceIds: input.serviceIds,
      staffMemberId: input.staffMemberId,
      online: true,
    });
    if (slots.length) return date;
  }
  return null;
}

async function upsertClient(
  tx: Tx,
  organizationId: string,
  data: { fullName: string; phone: string; email?: string | null; marketing?: boolean },
) {
  const [existing] = await tx
    .select()
    .from(clients)
    .where(and(eq(clients.organizationId, organizationId), eq(clients.phoneWhatsapp, data.phone), isNull(clients.deletedAt)));
  if (existing) {
    await tx
      .update(clients)
      .set({
        privacyConsentAt: existing.privacyConsentAt ?? new Date(),
        marketingConsentAt: data.marketing ? (existing.marketingConsentAt ?? new Date()) : existing.marketingConsentAt,
        email: existing.email ?? data.email ?? null,
      })
      .where(eq(clients.id, existing.id));
    return existing;
  }
  const [created] = await tx
    .insert(clients)
    .values({
      organizationId,
      fullName: data.fullName,
      phoneWhatsapp: data.phone,
      email: data.email ?? null,
      source: "online_booking",
      privacyConsentAt: new Date(),
      marketingConsentAt: data.marketing ? new Date() : null,
      searchText: buildSearchText(data.fullName, data.phone, data.email),
    })
    .returning();
  return created;
}

export async function createPublicBooking(input: PublicBookingInput): Promise<
  ActionResult<{ token: string; staffName: string; date: string; time: string; services: string[]; totalCents: number; durationMin: number }>
> {
  return runAction(async () => {
    const data = parseInput(publicBookingSchema, input);
    const phone = normalizeWhatsapp(data.whatsapp)!;
    if (!await rateLimit(`book-ip:${await ip()}`, 15, 60 * 60 * 1000) || !await rateLimit(`book-phone:${phone}`, 6, 60 * 60 * 1000)) {
      throw new ActionError("Muitas tentativas de agendamento. Aguarde alguns minutos.");
    }
    const { org, settings } = await onlineOrg(data.slug);
    const db = await getDb();
    const portalUserId = (await getSessionUser())?.id ?? null;

    // Recalcula a disponibilidade no servidor (nunca confia no navegador).
    const { slots, quotes } = await dayAvailability(db, org.id, {
      date: data.date,
      serviceIds: data.serviceIds,
      staffMemberId: settings.allowChooseBarber ? data.staffMemberId : null,
      online: true,
    });
    const slot = slots.find((s) => s.time === data.time);
    if (!slot) throw new ActionError("Esse horário acabou de ser reservado. Escolha outro, por favor.");

    const created = await db.transaction(async (tx) => {
      const client = await upsertClient(tx, org.id, {
        fullName: data.fullName,
        phone,
        email: data.email || null,
        marketing: data.marketingConsent,
      });
      if (client.onlineBookingBlocked) {
        throw new ActionError("Para agendar, fale com a barbearia pelo WhatsApp.");
      }
      const [{ future }] = await tx
        .select({ future: count() })
        .from(appointments)
        .where(
          and(
            eq(appointments.clientId, client.id),
            gt(appointments.startsAt, new Date()),
            notInArray(appointments.status, ["cancelled", "no_show", "completed"]),
          ),
        );
      if (future >= settings.maxFutureBookingsPerClient) {
        throw new ActionError(
          `Você já tem ${future} horário(s) marcado(s). Para marcar outro, fale com a barbearia ou gerencie pelo link recebido.`,
        );
      }

      // "Sem preferência": o profissional livre com menos atendimentos no dia.
      let staffId = slot.staffIds[0];
      if (!data.staffMemberId || !settings.allowChooseBarber) {
        const dayStart = zonedDateTime(data.date, "00:00");
        const dayEnd = zonedDateTime(data.date, "23:59");
        const loads = await Promise.all(
          slot.staffIds.map(async (id) => {
            const [{ n }] = await tx
              .select({ n: count() })
              .from(appointments)
              .where(
                and(
                  eq(appointments.staffMemberId, id),
                  gt(appointments.startsAt, dayStart),
                  lt(appointments.startsAt, dayEnd),
                  notInArray(appointments.status, ["cancelled", "no_show"]),
                ),
              );
            return { id, n };
          }),
        );
        loads.sort((a, b) => a.n - b.n);
        staffId = loads[0].id;
      } else if (!slot.staffIds.includes(data.staffMemberId)) {
        throw new ActionError("Esse horário acabou de ser reservado. Escolha outro, por favor.");
      } else {
        staffId = data.staffMemberId;
      }

      try {
        const appt = await createAppointmentTx(tx, {
          organizationId: org.id,
          clientId: client.id,
          staffMemberId: staffId,
          startsAt: zonedDateTime(data.date, data.time),
          serviceIds: data.serviceIds,
          source: portalUserId && client.userId === portalUserId ? "portal" : "online",
          notes: data.notes || null,
          createdBy: null,
          actorType: "client",
        });
        return { appt, clientName: client.fullName };
      } catch (error) {
        if (error instanceof ActionError) throw new ActionError("Esse horário acabou de ser reservado. Escolha outro, por favor.");
        throw error;
      }
    });

    const quote = quotes.find((q) => q.staffMemberId === created.appt.staffMemberId);
    const [staff] = await db
      .select({ fullName: staffMembers.fullName, nickname: staffMembers.nickname })
      .from(staffMembers)
      .where(eq(staffMembers.id, created.appt.staffMemberId));
    const svc = await db.select({ id: services.id, name: services.name }).from(services).where(inArray(services.id, data.serviceIds));

    await notifyStaffAndDesk(db, org.id, created.appt.staffMemberId, {
      type: "online_booking",
      title: `Novo agendamento online: ${created.clientName}`,
      body: `${formatDate(created.appt.startsAt)} às ${formatTime(created.appt.startsAt)} · ${svc.map((s) => s.name).join(" + ")}`,
      link: `/app/agenda?data=${data.date}`,
    });

    return {
      token: manageToken(created.appt.id),
      staffName: staff?.nickname || staff?.fullName || "",
      date: data.date,
      time: data.time,
      services: data.serviceIds.map((id) => svc.find((s) => s.id === id)?.name ?? ""),
      totalCents: quote?.priceCents ?? 0,
      durationMin: quote?.durationMin ?? 0,
    };
  }, "Agendamento confirmado!");
}

export async function joinPublicWaitlist(input: PublicWaitlistInput): Promise<ActionResult> {
  return runAction(async () => {
    const data = parseInput(publicWaitlistSchema, input);
    const phone = normalizeWhatsapp(data.whatsapp)!;
    if (!await rateLimit(`wait:${await ip()}`, 10, 60 * 60 * 1000)) throw new ActionError("Muitas tentativas. Aguarde alguns minutos.");
    const { org } = await onlineOrg(data.slug);
    const db = await getDb();
    await db.transaction(async (tx) => {
      const client = await upsertClient(tx, org.id, { fullName: data.fullName, phone });
      const validServices = data.serviceIds.length
        ? await tx.select({ id: services.id }).from(services).where(and(eq(services.organizationId, org.id), inArray(services.id, data.serviceIds)))
        : [];
      await tx.insert(waitlistEntries).values({
        organizationId: org.id,
        clientId: client.id,
        date: data.date,
        period: "any",
        serviceIds: validServices.map((s) => s.id),
        preferredStaffId: data.staffMemberId,
        notes: "Entrou pela página de agendamento",
      });
    });
    await notifyRoles(db, org.id, ["admin", "receptionist"], {
      type: "waitlist_joined",
      title: `${data.fullName} entrou na lista de espera`,
      body: `Para ${data.date.split("-").reverse().join("/")}.`,
      link: `/app/agenda?data=${data.date}&espera=1`,
    });
    return undefined;
  }, "Você entrou na lista de espera! Avisaremos pelo WhatsApp se liberar um horário.");
}

// ---------------- Gerenciar agendamento (/a/[token]) ----------------

async function appointmentFromToken(token: string) {
  const id = verifySignedId("manage", token);
  if (!id) throw new ActionError("Link inválido.");
  const db = await getDb();
  const [row] = await db
    .select({ appointment: appointments, settings: organizationSettings })
    .from(appointments)
    .innerJoin(organizationSettings, eq(organizationSettings.organizationId, appointments.organizationId))
    .where(eq(appointments.id, id));
  if (!row) throw new ActionError("Agendamento não encontrado.");
  if (row.appointment.startsAt.getTime() < Date.now() - 30 * 86_400_000) throw new ActionError("Este link expirou.");
  return row;
}

function assertBeforeDeadline(startsAt: Date, hours: number) {
  if (startsAt.getTime() - Date.now() < hours * 3_600_000) {
    throw new ActionError("O prazo para cancelar ou reagendar online terminou. Fale com a barbearia.");
  }
}

export async function confirmByClient(token: string): Promise<ActionResult> {
  return runAction(async () => {
    const { appointment } = await appointmentFromToken(token);
    if (!["scheduled", "confirmed"].includes(appointment.status)) throw new ActionError("Este agendamento não pode mais ser confirmado.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx.update(appointments).set({ status: "confirmed", confirmedAt: new Date() }).where(eq(appointments.id, appointment.id));
      await logEvent(tx, {
        organizationId: appointment.organizationId,
        appointmentId: appointment.id,
        action: "confirmed_by_client",
        fromStatus: appointment.status,
        toStatus: "confirmed",
        actorId: null,
        actorType: "client",
      });
    });
    return undefined;
  }, "Presença confirmada. Até lá!");
}

export async function cancelByClient(token: string, reason: string): Promise<ActionResult> {
  return runAction(async () => {
    const { appointment, settings } = await appointmentFromToken(token);
    if (!["scheduled", "confirmed"].includes(appointment.status)) throw new ActionError("Este agendamento não pode mais ser cancelado.");
    assertBeforeDeadline(appointment.startsAt, settings.cancelDeadlineHours);
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx
        .update(appointments)
        .set({ status: "cancelled", cancelledBy: "client", cancelReason: reason.slice(0, 300) || "Cancelado pelo cliente" })
        .where(eq(appointments.id, appointment.id));
      await logEvent(tx, {
        organizationId: appointment.organizationId,
        appointmentId: appointment.id,
        action: "cancelled_by_client",
        fromStatus: appointment.status,
        toStatus: "cancelled",
        actorId: null,
        actorType: "client",
        metadata: reason ? { reason: reason.slice(0, 300) } : {},
      });
    });
    await notifyStaffAndDesk(db, appointment.organizationId, appointment.staffMemberId, {
      type: "client_cancelled",
      title: "Cliente cancelou um agendamento",
      body: `${formatDate(appointment.startsAt)} às ${formatTime(appointment.startsAt)}${reason ? ` · ${reason.slice(0, 120)}` : ""}`,
      link: `/app/agenda?data=${appointment.startsAt.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}`,
    });
    await notifyWaitlist(appointment.organizationId, {
      date: appointment.startsAt.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
      startsAt: appointment.startsAt,
    });
    return undefined;
  }, "Agendamento cancelado.");
}

export async function getManageSlots(token: string, date: string) {
  try {
    const { appointment } = await appointmentFromToken(token);
    const db = await getDb();
    const serviceIds = (
      await db.select({ id: appointmentServices.serviceId }).from(appointmentServices).where(eq(appointmentServices.appointmentId, appointment.id))
    ).map((s) => s.id);
    const { slots } = await dayAvailability(db, appointment.organizationId, {
      date,
      serviceIds,
      staffMemberId: appointment.staffMemberId,
      online: true,
      ignoreAppointmentId: appointment.id,
    });
    return slots.map((s) => s.time);
  } catch {
    return [];
  }
}

export async function rescheduleByClient(token: string, date: string, time: string): Promise<ActionResult> {
  return runAction(async () => {
    const { appointment, settings } = await appointmentFromToken(token);
    if (!["scheduled", "confirmed"].includes(appointment.status)) throw new ActionError("Este agendamento não pode mais ser reagendado.");
    assertBeforeDeadline(appointment.startsAt, settings.cancelDeadlineHours);
    const slots = await getManageSlots(token, date);
    if (!slots.includes(time)) throw new ActionError("Esse horário não está mais disponível. Escolha outro.");
    const startsAt = zonedDateTime(date, time);
    const endsAt = new Date(startsAt.getTime() + (appointment.endsAt.getTime() - appointment.startsAt.getTime()));
    const db = await getDb();
    await db.transaction(async (tx) => {
      await assertNoTimeOff(tx, appointment.staffMemberId, startsAt, endsAt);
      try {
        await tx.update(appointments).set({ startsAt, endsAt, status: "scheduled", reminderSentAt: null }).where(eq(appointments.id, appointment.id));
      } catch (error) {
        if (isExclusionViolation(error)) throw new ActionError("Esse horário não está mais disponível. Escolha outro.");
        throw error;
      }
      await logEvent(tx, {
        organizationId: appointment.organizationId,
        appointmentId: appointment.id,
        action: "rescheduled_by_client",
        actorId: null,
        actorType: "client",
        metadata: { from: appointment.startsAt.toISOString(), to: startsAt.toISOString() },
      });
    });
    await notifyStaffAndDesk(db, appointment.organizationId, appointment.staffMemberId, {
      type: "client_rescheduled",
      title: "Cliente reagendou um horário",
      body: `De ${formatDate(appointment.startsAt)} ${formatTime(appointment.startsAt)} para ${formatDate(startsAt)} ${formatTime(startsAt)}`,
      link: `/app/agenda?data=${date}`,
    });
    return undefined;
  }, "Horário alterado!");
}

// ---------------- Avaliação (/avaliar/[token]) ----------------

export async function submitReview(input: ReviewInput): Promise<ActionResult> {
  return runAction(async () => {
    const data = parseInput(reviewSchema, input);
    const id = verifySignedId("review", data.token);
    if (!id) throw new ActionError("Link de avaliação inválido.");
    const db = await getDb();
    const [appt] = await db.select().from(appointments).where(eq(appointments.id, id));
    if (!appt || appt.status !== "completed") throw new ActionError("Este atendimento ainda não pode ser avaliado.");
    const [existing] = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.appointmentId, id));
    if (existing) throw new ActionError("Este atendimento já foi avaliado. Obrigado!");
    await db.insert(reviews).values({
      organizationId: appt.organizationId,
      appointmentId: appt.id,
      clientId: appt.clientId,
      staffMemberId: appt.staffMemberId,
      rating: data.rating,
      tags: data.tags,
      comment: data.comment || null,
    });
    if (data.rating <= 3) {
      await notifyRoles(db, appt.organizationId, ["admin"], {
        type: "low_review",
        title: `Avaliação baixa: ${data.rating} ${data.rating === 1 ? "estrela" : "estrelas"}`,
        body: data.comment?.slice(0, 140) || "Sem comentário.",
        link: "/app/avaliacoes",
      });
    }
    return undefined;
  }, "Obrigado pela avaliação!");
}

export async function requestSubscription(input: SubscriptionRequestInput): Promise<ActionResult> {
  return runAction(async () => {
    const data = parseInput(subscriptionRequestSchema, input);
    if (!await rateLimit(`subreq:${await ip()}`, 5, 60 * 60 * 1000)) throw new ActionError("Muitas tentativas. Aguarde alguns minutos.");
    const found = await findPublicOrganization(data.slug);
    if (!found) throw new ActionError("Barbearia não encontrada.");
    const db = await getDb();
    const [plan] = await db
      .select({ id: subscriptionPlans.id, name: subscriptionPlans.name })
      .from(subscriptionPlans)
      .where(and(eq(subscriptionPlans.id, data.planId), eq(subscriptionPlans.organizationId, found.org.id), eq(subscriptionPlans.isActive, true)));
    if (!plan) throw new ActionError("Plano indisponível.");
    await db.insert(subscriptionRequests).values({
      organizationId: found.org.id,
      planId: plan.id,
      name: data.fullName,
      phoneWhatsapp: normalizeWhatsapp(data.whatsapp)!,
    });
    await notifyRoles(db, found.org.id, ["admin", "receptionist"], {
      type: "subscription_request",
      title: `${data.fullName} quer assinar o ${plan.name}`,
      body: "Entre em contato pelo WhatsApp para fechar a assinatura.",
      link: "/app/clube",
    });
    return undefined;
  }, "Pedido enviado! A barbearia vai falar com você pelo WhatsApp.");
}
