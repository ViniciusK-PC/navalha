import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { cashMovements, cashSessions, orders } from "@/api/db/schema";
import { formatCurrency } from "@/shared/format";
import { notifyRoles } from "@/api/lib/notify";
import { sessionSummary } from "@/api/modules/cash/server";


export async function openCash(openingAmountCents: number): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("cash.manage");
    if (!Number.isInteger(openingAmountCents) || openingAmountCents < 0) throw new ActionError("Informe o troco inicial.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [open] = await tx
        .select({ id: cashSessions.id })
        .from(cashSessions)
        .where(and(eq(cashSessions.organizationId, ctx.organization.id), eq(cashSessions.status, "open")));
      if (open) throw new ActionError("Já existe um caixa aberto.");
      const [session] = await tx
        .insert(cashSessions)
        .values({ organizationId: ctx.organization.id, openedBy: ctx.user.id, openingAmountCents })
        .returning({ id: cashSessions.id });
      // Comandas abertas passam a pertencer a este caixa.
      await tx
        .update(orders)
        .set({ cashSessionId: session.id })
        .where(and(eq(orders.organizationId, ctx.organization.id), eq(orders.status, "open")));
      await audit(tx, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "cash", entityId: session.id, action: "opened", metadata: { openingAmountCents } });
    });
    return undefined;
  }, "Caixa aberto.");
}

const movementSchema = z.object({
  type: z.enum(["withdrawal", "deposit"]),
  amountCents: z.number().int().min(1, "Informe o valor."),
  reason: z.string().trim().min(3, "Informe o motivo.").max(200),
});

export async function addCashMovement(input: z.input<typeof movementSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("cash.manage");
    const data = parseInput(movementSchema, input);
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(cashSessions)
        .where(and(eq(cashSessions.organizationId, ctx.organization.id), eq(cashSessions.status, "open")));
      if (!session) throw new ActionError("Não há caixa aberto.");
      if (data.type === "withdrawal") {
        const summary = await sessionSummary(tx, session.id);
        if (data.amountCents > summary.expectedCash) {
          throw new ActionError(`A sangria é maior que o dinheiro esperado na gaveta (${formatCurrency(summary.expectedCash)}).`);
        }
      }
      await tx.insert(cashMovements).values({
        organizationId: ctx.organization.id,
        cashSessionId: session.id,
        type: data.type,
        amountCents: data.amountCents,
        reason: data.reason,
        createdBy: ctx.user.id,
      });
    });
    return undefined;
  }, input.type === "withdrawal" ? "Sangria registrada." : "Suprimento registrado.");
}

const closeSchema = z.object({
  counted: z.record(z.string(), z.number().int().min(0)),
  notes: z.string().max(500).optional(),
});

export async function closeCash(input: z.input<typeof closeSchema>): Promise<ActionResult<{ differenceCents: number }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("cash.manage");
    const data = parseInput(closeSchema, input);
    if (data.counted.cash === undefined) throw new ActionError("Informe o dinheiro contado na gaveta.");
    const db = await getDb();
    const difference = await db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(cashSessions)
        .where(and(eq(cashSessions.organizationId, ctx.organization.id), eq(cashSessions.status, "open")));
      if (!session) throw new ActionError("Não há caixa aberto.");
      const summary = await sessionSummary(tx, session.id);
      const expected: Record<string, number> = { cash: summary.expectedCash };
      for (const m of summary.byMethod) if (m.kind !== "cash") expected[m.methodId] = m.amountCents;
      let diff = 0;
      for (const [key, value] of Object.entries(expected)) {
        if (data.counted[key] !== undefined) diff += data.counted[key] - value;
      }
      await tx
        .update(cashSessions)
        .set({
          status: "closed",
          closedAt: new Date(),
          closedBy: ctx.user.id,
          expected,
          counted: data.counted,
          differenceCents: diff,
          notes: data.notes || null,
        })
        .where(eq(cashSessions.id, session.id));
      await audit(tx, {
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        entityType: "cash",
        entityId: session.id,
        action: "closed",
        metadata: { expected, counted: data.counted, difference: diff },
      });
      if (diff !== 0) {
        await notifyRoles(tx, ctx.organization.id, ["admin"], {
          type: "cash_difference",
          title: `Caixa fechado com ${diff > 0 ? "sobra" : "falta"} de ${formatCurrency(Math.abs(diff))}`,
          body: `Fechado por ${ctx.user.fullName}.`,
          link: "/app/caixa",
        });
      }
      return diff;
    });
    return { differenceCents: difference };
  });
}
