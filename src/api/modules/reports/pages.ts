import { ActionError } from "@/api/lib/actions";
import { requireActionContext } from "@/api/lib/auth/context";
import { agendaReport, clientsReport, clubReport, productsReport, revenueReport, teamReport } from "@/api/modules/reports/queries";
import { can } from "@/shared/permissions";
import { allowedReportTabs, type ReportTab } from "@/shared/report-types";

/** Relatório de uma aba e período. Cada perfil só enxerga as abas permitidas a ele. */
export async function getReportPage(input: { tab: ReportTab; from: string; to: string }) {
  const ctx = await requireActionContext(undefined, { read: true });
  const full = can(ctx.role, "reports.view");
  const operational = can(ctx.role, "reports.operational");
  const own = can(ctx.role, "reports.own");
  if (!full && !operational && !own) throw new ActionError("Você não tem permissão para fazer isso.", undefined, 403);
  if (!allowedReportTabs({ full, operational }).includes(input.tab)) throw new ActionError("Você não tem permissão para fazer isso.", undefined, 403);

  const orgId = ctx.organization.id;
  const period = { from: input.from, to: input.to };
  const ownStaff = !full && !operational ? (ctx.staffMember?.id ?? "00000000-0000-0000-0000-000000000000") : undefined;
  switch (input.tab) {
    case "faturamento":
      return revenueReport(orgId, period);
    case "agenda":
      return agendaReport(orgId, period, ownStaff);
    case "clientes":
      return clientsReport(orgId, period);
    case "equipe":
      return teamReport(orgId, period, ownStaff);
    case "produtos":
      return productsReport(orgId, period);
    case "clube":
      return clubReport(orgId, period);
  }
}
