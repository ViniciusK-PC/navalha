import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PeriodPicker } from "@/web/components/common/period-picker";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { periodFromParams } from "@/shared/periods";
import { ReportsView } from "@/web/features/reports/components/reports-view";
import { allowedReportTabs, REPORT_TABS, type ReportTab } from "@/shared/report-types";

export const metadata: Metadata = { title: "Relatórios" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ aba?: string; de?: string; ate?: string; periodo?: string }> }) {
  const ctx = await requireAppContext();
  const full = can(ctx.role, "reports.view");
  const operational = can(ctx.role, "reports.operational");
  const own = can(ctx.role, "reports.own");
  if (!full && !operational && !own) redirect("/app?erro=permissao");

  // Administração vê tudo; recepção vê agenda, clientes e produtos; barbeiro vê só os próprios números.
  const allowed = allowedReportTabs({ full, operational });
  const tabs = REPORT_TABS.filter((t) => allowed.includes(t.key)).map((t) => ({ ...t, label: !full && !operational && t.key === "equipe" ? "Meus números" : t.label }));
  const sp = await searchParams;
  const active = (allowed.includes(sp.aba as ReportTab) ? sp.aba : allowed[0]) as ReportTab;
  const period = periodFromParams(sp);
  const report = await apiServer.reports.getReportPage({ tab: active, ...period });

  return (
    <Suspense>
      <ReportsView
        title={full || operational ? "Relatórios" : "Meus relatórios"}
        tabs={tabs}
        active={active}
        report={report}
        period={period}
        periodPicker={<PeriodPicker from={period.from} to={period.to} presets={["hoje", "semana", "mes", "mes-passado", "3-meses", "ano"]} />}
      />
    </Suspense>
  );
}
