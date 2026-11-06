import type { Metadata } from "next";
import { Suspense } from "react";
import { DateRangeFilter } from "@/web/components/common/date-range-filter";
import { FilterBar } from "@/web/components/common/filter-bar";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { paymentMethodKindLabels } from "@/shared/i18n/pt-BR";
import { can } from "@/shared/permissions";
import { OrdersView } from "@/web/features/orders/components/orders-view";
import type { HistoryFilters } from "@/api/modules/orders/queries";

export const metadata: Metadata = { title: "Comandas" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<HistoryFilters & { aba?: string }> }) {
  const ctx = await requireAppContext({ permission: "orders.view" });
  const params = await searchParams;
  const { open, history, barbers } = await apiServer.orders.getOrdersPage(params);
  const historyTab = params.aba === "historico" || !!(params.de || params.ate || params.q || params.status || params.pagamento || params.barbeiro || params.pagina);

  return (
    <Suspense>
      <OrdersView
        openOrders={open}
        history={history}
        canCreate={can(ctx.role, "orders.manage")}
        defaultTab={historyTab ? "historico" : "abertas"}
        filters={
          <div className="grid gap-2">
            <DateRangeFilter />
            <FilterBar
              searchPlaceholder="Número da comanda ou cliente"
              selects={[
                { key: "status", placeholder: "Status", allLabel: "Fechadas e canceladas", options: [{ value: "fechadas", label: "Fechadas" }, { value: "canceladas", label: "Canceladas" }] },
                ...(ctx.role === "barber" ? [] : [{ key: "barbeiro", placeholder: "Barbeiro", allLabel: "Todos os barbeiros", options: barbers.map((b) => ({ value: b.id, label: b.fullName })) }]),
                {
                  key: "pagamento",
                  placeholder: "Pagamento",
                  allLabel: "Todas as formas",
                  options: Object.entries(paymentMethodKindLabels).filter(([k]) => k !== "other").map(([value, label]) => ({ value, label })),
                },
              ]}
            />
          </div>
        }
      />
    </Suspense>
  );
}
