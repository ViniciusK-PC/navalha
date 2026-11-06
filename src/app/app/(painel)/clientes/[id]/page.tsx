import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can, canSeeClientContact } from "@/shared/permissions";
import { ClientProfile } from "@/web/features/clients/components/client-profile";

export const metadata: Metadata = { title: "Cliente" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await requireAppContext({ permission: "clients.view" });
  const data = await apiServer.clients.getClientPage(id);
  if (!data) notFound();

  const { client } = data;
  const showContact = canSeeClientContact(ctx.role, ctx.settings);
  const interval = client.visitsCount >= 3 && client.avgReturnDays ? client.avgReturnDays : ctx.settings.defaultReturnDays;
  const expectedReturn = client.lastVisitAt ? new Date(client.lastVisitAt.getTime() + interval * 86_400_000) : null;
  const now = Date.now();
  const missingDays = Math.max(2 * (client.avgReturnDays ?? ctx.settings.defaultReturnDays), 60);

  return (
    <ClientProfile
      client={client}
      stats={{
        expectedReturn,
        returnDue: !!expectedReturn && Math.abs(expectedReturn.getTime() - now) <= 7 * 86_400_000,
        missing: !!client.lastVisitAt && now - client.lastVisitAt.getTime() > missingDays * 86_400_000,
        isSubscriber: data.subscriptions.some((s) => s.sub.status === "active" || s.sub.status === "past_due"),
      }}
      preferences={data.preferences}
      photos={data.photos}
      notes={data.notes.map((n) => ({ ...n.note, authorName: n.authorName }))}
      history={data.history.map((h) => ({
        id: h.appointment.id,
        startsAt: h.appointment.startsAt,
        status: h.appointment.status,
        staffName: h.staffName,
        services: h.services,
        orderTotal: h.orderTotal,
        orderNumber: h.orderNumber,
      }))}
      subscriptions={data.subscriptions.map((s) => ({
        id: s.sub.id,
        planName: s.planName,
        status: s.sub.status,
        startedAt: s.sub.startedAt,
        currentPeriodEnd: s.sub.currentPeriodEnd,
      }))}
      loyalty={data.loyalty}
      reviews={data.reviews}
      barbers={data.barbers}
      showContact={showContact}
      perms={{
        edit: can(ctx.role, "clients.edit"),
        preferences: can(ctx.role, "clients.preferences"),
        delete: can(ctx.role, "clients.delete"),
        schedule: can(ctx.role, "agenda.manage_own"),
        orders: can(ctx.role, "orders.manage"),
        viewAs: ctx.role === "admin",
      }}
    />
  );
}
