import type { Metadata } from "next";
import { Suspense } from "react";
import { FilterBar } from "@/web/components/common/filter-bar";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { normalizeSearch } from "@/shared/validators";
import { ServicesView } from "@/web/features/services/components/services-view";

export const metadata: Metadata = { title: "Serviços" };

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; categoria?: string; status?: string }>;
}) {
  const ctx = await requireAppContext({ permission: "services.view" });
  const canManage = can(ctx.role, "services.manage");
  const { categories, services, barbers } = await apiServer.services.getServicesPage();
  const params = await searchParams;

  const q = normalizeSearch(params.q ?? "");
  const status = params.status ?? "";
  const filtered = services.filter((s) => {
    if (q && !normalizeSearch(`${s.name} ${s.description ?? ""}`).includes(q)) return false;
    if (params.categoria === "sem" ? s.categoryId !== null : params.categoria && s.categoryId !== params.categoria) return false;
    if (status === "ativos" && !s.isActive) return false;
    if (status === "inativos" && s.isActive) return false;
    return true;
  });

  const groups = [
    ...categories.map((c) => ({ id: c.id, name: c.name, services: filtered.filter((s) => s.categoryId === c.id) })),
    { id: null, name: "Sem categoria", services: filtered.filter((s) => !s.categoryId) },
  ];

  return (
    <Suspense>
      <ServicesView
        groups={groups}
        categories={categories.map((c) => ({
          id: c.id,
          name: c.name,
          count: services.filter((s) => s.categoryId === c.id).length,
        }))}
        barbers={barbers}
        canManage={canManage}
        totalServices={services.length}
        filters={
          <FilterBar
            searchPlaceholder="Buscar serviço"
            selects={[
              {
                key: "categoria",
                placeholder: "Categoria",
                allLabel: "Todas as categorias",
                options: [...categories.map((c) => ({ value: c.id, label: c.name })), { value: "sem", label: "Sem categoria" }],
              },
              {
                key: "status",
                placeholder: "Status",
                allLabel: "Ativos e inativos",
                options: [
                  { value: "ativos", label: "Somente ativos" },
                  { value: "inativos", label: "Somente inativos" },
                ],
              },
            ]}
          />
        }
      />
    </Suspense>
  );
}
