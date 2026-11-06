import { AppShell } from "@/web/components/layout/app-shell";
import { requireAppContext } from "@/web/lib/session";
import { roleLabels } from "@/shared/i18n/pt-BR";
import { navigationFor, quickActionsFor } from "@/web/lib/navigation";
import { can } from "@/shared/permissions";
import { apiServer } from "@/web/api/server";
import { DemoBanner } from "@/web/features/demo/components/demo-data-card";
import { ViewAsBanner } from "@/web/features/view-as/components/view-as-banner";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireAppContext();
  const shell = await apiServer.panel.getPanelShell();

  return (
    <>
      {ctx.viewingAs && <ViewAsBanner name={ctx.viewingAs.name} roleLabel={ctx.viewingAs.roleLabel} />}
      <AppShell
        groups={navigationFor(ctx.role)}
        organizationName={ctx.organization.name}
        planBadge={ctx.role === "admin" ? shell.planBadge : null}
        quickActions={quickActionsFor(ctx.role)}
        cashStatus={shell.cashStatus}
        canSearchClients={can(ctx.role, "clients.view")}
        user={{
          name: ctx.user.fullName,
          email: ctx.user.email,
          avatarUrl: ctx.user.avatarUrl,
          roleLabel: roleLabels[ctx.role],
          viewAsBarbers: shell.viewAsBarbers,
        }}
      >
        {shell.hasDemo && <DemoBanner canRemove={can(ctx.role, "settings.organization")} />}
        {children}
      </AppShell>
    </>
  );
}
