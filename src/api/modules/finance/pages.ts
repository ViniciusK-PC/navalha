import { requireActionContext } from "@/api/lib/auth/context";
import { lastMonths, listExpenses, listMovements, listPayables, listPaymentMethods, monthResult } from "@/api/modules/finance/queries";

/** Tela do financeiro de um mês (aaaa-mm): resultado, despesas, contas a pagar e movimentação. */
export async function getFinancePage(month: string) {
  const ctx = await requireActionContext("finance.view", { read: true });
  const orgId = ctx.organization.id;
  const [result, series, expenses, payables, movements, methods] = await Promise.all([
    monthResult(orgId, month),
    lastMonths(orgId, month),
    listExpenses(orgId, month),
    listPayables(orgId),
    listMovements(orgId, month),
    listPaymentMethods(orgId),
  ]);
  return { result, series, expenses, payables, movements, methods };
}
