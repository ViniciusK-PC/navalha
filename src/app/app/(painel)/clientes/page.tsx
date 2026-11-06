import type { Metadata } from "next";
import { Suspense } from "react";
import { FilterBar } from "@/web/components/common/filter-bar";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { ClientsView } from "@/web/features/clients/components/clients-view";
import type { ClientFilters } from "@/api/modules/clients/queries";
import { CLIENT_SOURCES, clientSourceLabels } from "@/shared/schemas/clients";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<ClientFilters> }) {
  const ctx = await requireAppContext({ permission: "clients.view" });
  const filters = await searchParams;
  const { barbers, tags, ...list } = await apiServer.clients.getClientsPage(filters);

  return (
    <Suspense>
      <ClientsView
        rows={list.rows}
        page={list.page}
        pages={list.pages}
        total={list.total}
        all={list.all}
        barbers={barbers}
        canCreate={can(ctx.role, "clients.create")}
        canImport={can(ctx.role, "clients.create") && ctx.role !== "barber"}
        canExport={can(ctx.role, "clients.export")}
        filters={
          <FilterBar
            searchPlaceholder="Buscar por nome, WhatsApp ou e-mail"
            selects={[
              {
                key: "filtro",
                placeholder: "Situação",
                allLabel: "Todos os clientes",
                options: [
                  { value: "para-retorno", label: "Para retorno (esta semana)" },
                  { value: "sumidos", label: "Sumidos" },
                  { value: "aniversariantes", label: "Aniversariantes do mês" },
                  { value: "assinantes", label: "Assinantes do clube" },
                  { value: "com-faltas", label: "Com faltas" },
                  { value: "bloqueados", label: "Bloqueados" },
                  { value: "nunca-vieram", label: "Ainda não vieram" },
                ],
              },
              {
                key: "barbeiro",
                placeholder: "Barbeiro preferido",
                allLabel: "Todos os barbeiros",
                options: barbers.map((b) => ({ value: b.id, label: b.fullName })),
              },
              {
                key: "origem",
                placeholder: "Origem",
                allLabel: "Todas as origens",
                options: CLIENT_SOURCES.map((s) => ({ value: s, label: clientSourceLabels[s] })),
              },
              ...(tags.length
                ? [{ key: "tag", placeholder: "Etiqueta", allLabel: "Todas as etiquetas", options: tags.map((t) => ({ value: t, label: t })) }]
                : []),
              {
                key: "ordem",
                placeholder: "Ordenar",
                allLabel: "Nome (A–Z)",
                options: [
                  { value: "ultima-visita", label: "Última visita" },
                  { value: "total-gasto", label: "Total gasto" },
                  { value: "visitas", label: "Mais visitas" },
                  { value: "recentes", label: "Cadastrados recentemente" },
                ],
              },
            ]}
          />
        }
      />
    </Suspense>
  );
}
