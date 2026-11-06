import type { Metadata } from "next";
import { Suspense } from "react";
import { FilterBar } from "@/web/components/common/filter-bar";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { normalizeSearch } from "@/shared/validators";
import { TeamView } from "@/web/features/team/components/team-view";

export const metadata: Metadata = { title: "Equipe" };

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; tipo?: string }>;
}) {
  const ctx = await requireAppContext({ permission: "team.view" });
  const team = await apiServer.team.getTeamPage();
  const params = await searchParams;
  const q = normalizeSearch(params.q ?? "");
  const status = params.status ?? "ativos";

  const rows = team.filter((s) => {
    if (q && !normalizeSearch(`${s.fullName} ${s.nickname ?? ""} ${s.email ?? ""} ${s.phone ?? ""}`).includes(q)) return false;
    if (status === "ativos" && !s.isActive) return false;
    if (status === "inativos" && s.isActive) return false;
    if (params.tipo === "barbeiros" && !s.isBarber) return false;
    if (params.tipo === "outros" && s.isBarber) return false;
    return true;
  });

  return (
    <Suspense>
      <TeamView
        rows={rows}
        total={team.length}
        canManage={can(ctx.role, "team.manage")}
        isOwner={ctx.isOwner}
        filters={
          <FilterBar
            searchPlaceholder="Buscar por nome, e-mail ou telefone"
            selects={[
              {
                key: "status",
                placeholder: "Status",
                allLabel: "Somente ativos",
                options: [
                  { value: "todos", label: "Ativos e inativos" },
                  { value: "inativos", label: "Somente inativos" },
                ],
              },
              {
                key: "tipo",
                placeholder: "Função",
                allLabel: "Todas as funções",
                options: [
                  { value: "barbeiros", label: "Barbeiros" },
                  { value: "outros", label: "Recepção e gestão" },
                ],
              },
            ]}
          />
        }
      />
    </Suspense>
  );
}
