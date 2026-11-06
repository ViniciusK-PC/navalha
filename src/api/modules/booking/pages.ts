import { eq } from "drizzle-orm";
import { getDb } from "@/api/db";
import { appointments, appointmentServices, clients, organizations, organizationSettings, reviews, services, staffMembers } from "@/api/db/schema";
import { verifySignedId } from "@/api/lib/signing";
import { getPublicBookingPage } from "@/api/modules/booking/queries";
import { reviewToken } from "@/api/modules/scheduling/server";
import { formatTime } from "@/shared/format";
import { toISODate } from "@/shared/time";

/** Página pública da barbearia (/b/<link>). Retorna null se o link não existe. */
export async function getPublicPage(slug: string) {
  return getPublicBookingPage(slug);
}

/** Página "Meu agendamento" (/a/<token>): o link assinado é a credencial. */
export async function getManagePage(token: string) {
  const id = verifySignedId("manage", token);
  if (!id) return null;
  const db = await getDb();
  const [row] = await db
    .select({ appointment: appointments, org: organizations, settings: organizationSettings, client: clients, staff: staffMembers })
    .from(appointments)
    .innerJoin(organizations, eq(organizations.id, appointments.organizationId))
    .innerJoin(organizationSettings, eq(organizationSettings.organizationId, appointments.organizationId))
    .innerJoin(clients, eq(clients.id, appointments.clientId))
    .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
    .where(eq(appointments.id, id));
  if (!row || row.appointment.startsAt.getTime() < Date.now() - 30 * 86_400_000) return null;

  const { appointment: a, org, settings } = row;
  const [svc, [review]] = await Promise.all([
    db
      .select({ name: services.name })
      .from(appointmentServices)
      .innerJoin(services, eq(services.id, appointmentServices.serviceId))
      .where(eq(appointmentServices.appointmentId, a.id)),
    db.select({ id: reviews.id }).from(reviews).where(eq(reviews.appointmentId, a.id)),
  ]);

  return {
    accentColor: org.accentColor,
    clientHasAccount: !!row.client.userId,
    data: {
      token,
      reviewToken: a.status === "completed" ? reviewToken(a.id) : null,
      organizationName: org.name,
      organizationWhatsapp: org.whatsapp,
      address: [org.street && `${org.street}${org.number ? `, ${org.number}` : ""}`, org.district, org.city].filter(Boolean).join(" · "),
      clientFirstName: row.client.fullName.split(" ")[0],
      staffName: row.staff.nickname || row.staff.fullName.split(" ")[0],
      services: svc.map((s) => s.name),
      date: toISODate(a.startsAt),
      time: formatTime(a.startsAt),
      endTime: formatTime(a.endsAt),
      status: a.status,
      canChange: a.startsAt.getTime() - Date.now() >= settings.cancelDeadlineHours * 3_600_000,
      deadlineHours: settings.cancelDeadlineHours,
      reviewed: !!review,
    },
  };
}

/** Página de avaliação (/avaliar/<token>). */
export async function getReviewPage(token: string) {
  const id = verifySignedId("review", token);
  if (!id) return null;
  const db = await getDb();
  const [row] = await db
    .select({ appointment: appointments, org: organizations, settings: organizationSettings, staff: staffMembers })
    .from(appointments)
    .innerJoin(organizations, eq(organizations.id, appointments.organizationId))
    .innerJoin(organizationSettings, eq(organizationSettings.organizationId, appointments.organizationId))
    .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffMemberId))
    .where(eq(appointments.id, id));
  if (!row || row.appointment.status !== "completed") return null;
  const [existing] = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.appointmentId, row.appointment.id));
  return {
    organizationName: row.org.name,
    accentColor: row.org.accentColor,
    alreadyReviewed: !!existing,
    staffName: row.staff.nickname || row.staff.fullName.split(" ")[0],
    googleReviewUrl: row.settings.googleReviewUrl,
  };
}
