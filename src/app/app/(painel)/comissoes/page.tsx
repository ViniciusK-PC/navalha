import type { Metadata } from "next";
import { Suspense } from "react";
import { PeriodPicker } from "@/web/components/common/period-picker";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { periodFromParams } from "@/shared/periods";
import { CommissionsView } from "@/web/features/commissions/components/commissions-view";

export const metadata: Metadata = { title: "Comissões" };

export default async function CommissionsPage({ searchParams }: { searchParams: Promise<{ de?: string; ate?: string; periodo?: string }> }) {
  const ctx = await requireAppContext({ permission: "commissions.own" });
  const isAdmin = can(ctx.role, "commissions.manage");
  const period = periodFromParams(await searchParams);
  const { rows, staffPhones } = await apiServer.commissions.getCommissionsPage(period);
  return (
    <Suspense>
      <CommissionsView
        rows={rows}
        period={period}
        isAdmin={isAdmin}
        ownStaffId={ctx.staffMember?.id ?? null}
        staffPhones={staffPhones}
        periodPicker={<PeriodPicker from={period.from} to={period.to} presets={["semana", "quinzena", "mes", "mes-passado"]} />}
      />
    </Suspense>
  );
}
