import "server-only";
import { and, asc, avg, count, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import {
  closedDates,
  openingHours,
  organizations,
  organizationSettings,
  reviews,
  serviceCategories,
  services,
  staffMembers,
  staffServices,
  subscriptionPlans,
} from "@/api/db/schema";
import { todayISO } from "@/shared/time";

export async function findPublicOrganization(slug: string) {
  const db = await getDb();
  const [row] = await db
    .select({ org: organizations, settings: organizationSettings })
    .from(organizations)
    .innerJoin(organizationSettings, eq(organizationSettings.organizationId, organizations.id))
    .where(and(eq(organizations.slug, slug), isNull(organizations.deletedAt)));
  return row ?? null;
}

/** Tudo o que a página pública de agendamento mostra (somente dados públicos). */
export async function getPublicBookingPage(slug: string) {
  const found = await findPublicOrganization(slug);
  if (!found) return null;
  const { org, settings } = found;
  const db = await getDb();
  const today = todayISO();

  const [hours, closed, cats, svc, staff, links, publicReviews, [stats], plans] = await Promise.all([
    db.select().from(openingHours).where(eq(openingHours.organizationId, org.id)),
    db.select({ date: closedDates.date }).from(closedDates).where(eq(closedDates.organizationId, org.id)),
    db.select().from(serviceCategories).where(eq(serviceCategories.organizationId, org.id)).orderBy(asc(serviceCategories.sortOrder)),
    db
      .select()
      .from(services)
      .where(
        and(eq(services.organizationId, org.id), eq(services.isActive, true), eq(services.onlineBooking, true), isNull(services.deletedAt)),
      )
      .orderBy(asc(services.sortOrder), asc(services.name)),
    db
      .select()
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.organizationId, org.id),
          eq(staffMembers.isActive, true),
          eq(staffMembers.isBarber, true),
          eq(staffMembers.acceptsOnlineBooking, true),
          isNull(staffMembers.deletedAt),
        ),
      )
      .orderBy(asc(staffMembers.sortOrder)),
    db.select().from(staffServices).where(eq(staffServices.organizationId, org.id)),
    db
      .select({ rating: reviews.rating, comment: reviews.comment, createdAt: reviews.createdAt, tags: reviews.tags })
      .from(reviews)
      .where(and(eq(reviews.organizationId, org.id), eq(reviews.isPublic, true)))
      .orderBy(desc(reviews.createdAt))
      .limit(6),
    db.select({ total: count(), average: avg(reviews.rating) }).from(reviews).where(eq(reviews.organizationId, org.id)),
    db
      .select()
      .from(subscriptionPlans)
      .where(and(eq(subscriptionPlans.organizationId, org.id), eq(subscriptionPlans.isActive, true), eq(subscriptionPlans.showPublic, true))),
  ]);

  return {
    organization: {
      id: org.id,
      slug: org.slug,
      name: org.name,
      description: org.description,
      logoUrl: org.logoUrl,
      coverUrl: org.coverUrl,
      accentColor: org.accentColor,
      whatsapp: org.whatsapp,
      instagram: org.instagram,
      address: [org.street && `${org.street}${org.number ? `, ${org.number}` : ""}`, org.district, org.city && `${org.city}${org.state ? `/${org.state}` : ""}`]
        .filter(Boolean)
        .join(" · "),
    },
    settings: {
      onlineBookingEnabled: settings.onlineBookingEnabled,
      allowChooseBarber: settings.allowChooseBarber,
      maxAdvanceDays: settings.maxAdvanceDays,
      cancelDeadlineHours: settings.cancelDeadlineHours,
      confirmationMessage: settings.confirmationMessage,
      operationMode: settings.operationMode,
    },
    openingHours: hours.map((h) => ({ weekday: h.weekday, startTime: h.startTime.slice(0, 5), endTime: h.endTime.slice(0, 5) })),
    closedDates: closed.map((c) => c.date).filter((d) => d >= today),
    categories: cats.map((c) => ({ id: c.id, name: c.name })),
    services: svc.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      durationMin: s.durationMin,
      priceCents: s.priceCents,
      priceFrom: s.priceFrom,
      categoryId: s.categoryId,
      imageUrl: s.imageUrl,
    })),
    staff: staff.map((s) => ({
      id: s.id,
      name: s.nickname || s.fullName,
      photoUrl: s.photoUrl,
      specialties: s.specialties,
      bio: s.bio,
      calendarColor: s.calendarColor,
      serviceIds: links.filter((l) => l.staffMemberId === s.id).map((l) => l.serviceId),
    })),
    reviews: publicReviews,
    rating: stats.total >= 5 ? { average: Number(stats.average), total: stats.total } : null,
    plans: plans.map((p) => ({ id: p.id, name: p.name, description: p.description, priceCents: p.priceCents })),
  };
}

export type PublicBookingPage = NonNullable<Awaited<ReturnType<typeof getPublicBookingPage>>>;
