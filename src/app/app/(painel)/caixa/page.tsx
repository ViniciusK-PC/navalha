import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { CashView } from "@/web/features/cash/components/cash-view";

export const metadata: Metadata = { title: "Caixa" };

export default async function CashPage() {
  await requireAppContext({ permission: "cash.manage" });
  const { current, history } = await apiServer.cash.getCashPage();
  return <CashView current={current} history={history} />;
}
