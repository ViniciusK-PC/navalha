import type { Metadata } from "next";
import { Suspense } from "react";
import { FilterBar } from "@/web/components/common/filter-bar";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { normalizeSearch } from "@/shared/validators";
import { ProductsView } from "@/web/features/products/components/products-view";
import { PRODUCT_CATEGORIES, productCategoryLabels } from "@/shared/schemas/products";

export const metadata: Metadata = { title: "Produtos" };

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; categoria?: string; estoque?: string }>;
}) {
  const ctx = await requireAppContext({ permission: "products.view" });
  const all = await apiServer.products.getProductsPage();
  const params = await searchParams;
  const q = normalizeSearch(params.q ?? "");
  const rows = all.filter((p) => {
    if (q && !normalizeSearch(`${p.name} ${p.brand ?? ""} ${p.barcode ?? ""}`).includes(q)) return false;
    if (params.categoria && p.category !== params.categoria) return false;
    if (params.estoque === "baixo" && p.stock > p.minStock) return false;
    if (params.estoque === "inativos" && p.isActive) return false;
    return true;
  });

  return (
    <Suspense>
      <ProductsView
        rows={rows}
        total={all.length}
        canManage={can(ctx.role, "products.manage")}
        canEntry={can(ctx.role, "stock.entry")}
        filters={
          <FilterBar
            searchPlaceholder="Buscar por nome, marca ou código"
            selects={[
              { key: "categoria", placeholder: "Categoria", allLabel: "Todas as categorias", options: PRODUCT_CATEGORIES.map((c) => ({ value: c, label: productCategoryLabels[c] })) },
              {
                key: "estoque",
                placeholder: "Estoque",
                allLabel: "Todos",
                options: [
                  { value: "baixo", label: "Estoque baixo ou esgotado" },
                  { value: "inativos", label: "Inativos" },
                ],
              },
            ]}
          />
        }
      />
    </Suspense>
  );
}
