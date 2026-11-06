import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { todayISO } from "@/shared/time";
import { AgendaView } from "@/web/features/scheduling/components/agenda-view";

export const metadata: Metadata = { title: "Agenda" };

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ data?: string; visao?: string; barbeiro?: string; cliente?: string }>;
}) {
  const ctx = await requireAppContext({ permission: "agenda.view" });
  const params = await searchParams;
  const date = params.data && /^\d{4}-\d{2}-\d{2}$/.test(params.data) ? params.data : todayISO();
  const view = params.visao === "semana" ? "semana" : "dia";
  const data = await apiServer.scheduling.getAgendaPage({ date, view, staffId: params.barbeiro, clientId: params.cliente });

  return (
    <Suspense>
      <AgendaView
        date={date}
        view={view}
        days={data.days}
        staff={data.staff}
        columnsStaffIds={data.staffIds}
        appointments={data.appointments}
        blocks={data.blocks}
        openingHours={data.openingHours}
        workingHours={data.workingHours}
        waitlist={data.waitlist}
        services={data.services}
        slotIntervalMin={ctx.settings.slotIntervalMin}
        canManageAll={can(ctx.role, "agenda.manage_all")}
        ownStaffId={ctx.staffMember?.id ?? null}
        canOpenOrder={can(ctx.role, "orders.manage")}
        prefillClient={data.prefillClient}
      />
    </Suspense>
  );
}
