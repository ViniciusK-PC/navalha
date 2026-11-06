import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { StockView } from "@/web/features/products/components/stock-view";

export const metadata: Metadata = { title: "Estoque" };

export default async function StockPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const ctx = await requireAppContext({ permission: "products.view" });
  const { products, movements } = await apiServer.products.getStockPage();
  const { aba } = await searchParams;
  return (
    <StockView
      products={products}
      movements={movements}
      initialTab={["entrada", "inventario", "compras"].includes(aba ?? "") ? aba! : "movimentacoes"}
      canEntry={can(ctx.role, "stock.entry")}
      canManage={can(ctx.role, "products.manage")}
    />
  );
}
