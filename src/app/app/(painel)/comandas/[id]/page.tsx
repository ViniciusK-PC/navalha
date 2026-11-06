import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { canCheckout } from "@/shared/permissions";
import { OrderScreen } from "@/web/features/orders/components/order-screen";

export const metadata: Metadata = { title: "Comanda" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await requireAppContext({ permission: "orders.view" });
  const detail = await apiServer.orders.getOrderPage(id);
  if (!detail) notFound();
  return (
    <OrderScreen
      detail={detail}
      canCheckout={canCheckout(ctx.role, ctx.settings)}
      isAdmin={ctx.role === "admin"}
      isBarber={ctx.role === "barber"}
      ownStaffId={ctx.staffMember?.id ?? null}
    />
  );
}
