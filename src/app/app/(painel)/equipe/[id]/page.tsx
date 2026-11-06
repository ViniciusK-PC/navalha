import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { rowsToWeek } from "@/shared/schemas/hours";
import { StaffDetail } from "@/web/features/team/components/staff-detail";

export const metadata: Metadata = { title: "Profissional" };

export default async function StaffPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireAppContext();
  const isSelf = ctx.staffMember?.id === id;
  // Barbeiro pode ver a própria jornada e folgas; a equipe completa é para quem tem permissão.
  if (!can(ctx.role, "team.view") && !isSelf) redirect("/app?erro=permissao");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const detail = await apiServer.team.getStaffPage(id);
  if (!detail) notFound();
  const { staff } = detail;

  return (
    <StaffDetail
      staff={{
        id: staff.id,
        fullName: staff.fullName,
        nickname: staff.nickname,
        email: staff.email,
        phone: staff.phone,
        roleTitle: staff.roleTitle,
        isBarber: staff.isBarber,
        calendarColor: staff.calendarColor,
        commissionServicePercent: staff.commissionServicePercent,
        commissionProductPercent: staff.commissionProductPercent,
        subscriptionCommissionCents: staff.subscriptionCommissionCents,
        acceptsOnlineBooking: staff.acceptsOnlineBooking,
        bio: staff.bio,
        specialties: staff.specialties,
        photoUrl: staff.photoUrl,
        isActive: staff.isActive,
      }}
      days={rowsToWeek(detail.hours)}
      timeOff={detail.timeOff.map((t) => ({ id: t.id, startsAt: t.startsAt, endsAt: t.endsAt, reason: t.reason, note: t.note }))}
      services={detail.services}
      links={detail.links.map((l) => ({ serviceId: l.serviceId, priceCents: l.priceCents, durationMin: l.durationMin }))}
      access={detail.access}
      canManage={can(ctx.role, "team.manage")}
      isOwner={ctx.isOwner}
      isSelf={isSelf}
      hasFutureAppointments={detail.hasFutureAppointments}
    />
  );
}
