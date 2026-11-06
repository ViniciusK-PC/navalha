import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { expenses, paymentMethods } from "@/api/db/schema";
import { parseCurrencyToCents } from "@/shared/format";
import { zOptionalText, zRequiredText } from "@/shared/validators";
import { EXPENSE_CATEGORIES } from "@/shared/finance-constants";

const expenseSchema = z.object({
  id: z.string().uuid().optional(),
  category: z.enum(EXPENSE_CATEGORIES),
  description: zRequiredText(120),
  supplier: zOptionalText(80),
  amount: z.string().min(1, "Informe o valor."),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe o vencimento."),
  paid: z.boolean(),
  isRecurring: z.boolean(),
});

export async function saveExpense(input: z.input<typeof expenseSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("finance.view");
    const data = parseInput(expenseSchema, input);
    const amountCents = parseCurrencyToCents(data.amount);
    if (amountCents <= 0) throw new ActionError("Informe o valor.", { amount: "Informe o valor." });
    const values = {
      category: data.category,
      description: data.description,
      supplier: data.supplier || null,
      amountCents,
      dueDate: data.dueDate,
      status: data.paid ? ("paid" as const) : ("pending" as const),
      paidAt: data.paid ? new Date() : null,
      isRecurring: data.isRecurring,
    };
    const db = await getDb();
    if (data.id) {
      const [u] = await db
        .update(expenses)
        .set(values)
        .where(and(eq(expenses.id, data.id), eq(expenses.organizationId, ctx.organization.id)))
        .returning({ id: expenses.id });
      if (!u) throw new ActionError("Despesa não encontrada.");
    } else {
      await db.insert(expenses).values({ ...values, organizationId: ctx.organization.id });
    }
    return undefined;
  }, input.id ? "Despesa atualizada." : "Despesa lançada.");
}

export async function payExpense(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("finance.view");
    const db = await getDb();
    await db
      .update(expenses)
      .set({ status: "paid", paidAt: new Date() })
      .where(and(eq(expenses.id, id), eq(expenses.organizationId, ctx.organization.id)));
    return undefined;
  }, "Despesa marcada como paga.");
}

export async function cancelExpense(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("finance.view");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [e] = await tx.select().from(expenses).where(and(eq(expenses.id, id), eq(expenses.organizationId, ctx.organization.id)));
      if (!e) throw new ActionError("Despesa não encontrada.");
      if (e.category === "commissions") throw new ActionError("Pagamentos de comissão são controlados na página Comissões.");
      await tx.update(expenses).set({ status: "cancelled", isRecurring: false }).where(eq(expenses.id, id));
      await audit(tx, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "expense", entityId: id, action: "cancelled", metadata: { description: e.description } });
    });
    return undefined;
  }, "Despesa cancelada.");
}

const methodSchema = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(["pix", "cash", "debit", "credit", "credit_installments", "other"]),
  label: zRequiredText(40),
  feePercent: z.coerce.number().min(0).max(30),
  fixedFee: z.string().optional(),
  settlementDays: z.coerce.number().int().min(0).max(60),
  isActive: z.boolean(),
});

export async function savePaymentMethod(input: z.input<typeof methodSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("finance.view");
    const data = parseInput(methodSchema, input);
    const values = {
      kind: data.kind,
      label: data.label,
      feePercent: data.feePercent,
      fixedFeeCents: data.fixedFee ? parseCurrencyToCents(data.fixedFee) : 0,
      settlementDays: data.settlementDays,
      isActive: data.isActive,
    };
    const db = await getDb();
    if (data.id) {
      await db.update(paymentMethods).set(values).where(and(eq(paymentMethods.id, data.id), eq(paymentMethods.organizationId, ctx.organization.id)));
    } else {
      const [{ max }] = await db
        .select({ max: sql<number>`coalesce(max(${paymentMethods.sortOrder}), 0)::int` })
        .from(paymentMethods)
        .where(eq(paymentMethods.organizationId, ctx.organization.id));
      await db.insert(paymentMethods).values({ ...values, organizationId: ctx.organization.id, sortOrder: Number(max) + 1 });
    }
    return undefined;
  }, "Forma de pagamento salva.");
}
