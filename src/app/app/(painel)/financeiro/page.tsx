import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { todayISO } from "@/shared/time";
import { FinanceView } from "@/web/features/finance/components/finance-view";

export const metadata: Metadata = { title: "Financeiro" };

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  await requireAppContext({ permission: "finance.view" });
  const { mes } = await searchParams;
  const today = todayISO();
  const month = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : today.slice(0, 7);
  const { result, series, expenses, payables, movements, methods } = await apiServer.finance.getFinancePage(month);
  return (
    <Suspense>
      <FinanceView
        month={month}
        result={result}
        series={series}
        expenses={expenses}
        payables={payables}
        movements={movements}
        methods={methods}
        today={today}
      />
    </Suspense>
  );
}
