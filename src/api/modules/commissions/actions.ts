import { and, eq, gte, isNull, lt, lte } from "drizzle-orm";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { commissionEntries, commissionPayouts, expenses, staffAdvances, staffMembers } from "@/api/db/schema";
import { formatCurrency, parseCurrencyToCents } from "@/shared/format";
import { todayISO, zonedDateTime } from "@/shared/time";
import { commissionStatement, type Period } from "@/api/modules/commissions/queries";

const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Extrato (o barbeiro só vê o próprio). */
export async function loadStatement(staffMemberId: string, period: Period) {
  const ctx = await requireActionContext("commissions.own", { read: true });
  if (ctx.role !== "admin" && ctx.staffMember?.id !== staffMemberId) {
    throw new Error("Sem permissão");
  }
  if (!zDate.safeParse(period.from).success || !zDate.safeParse(period.to).success) throw new Error("Período inválido");
  return commissionStatement(ctx.organization.id, staffMemberId, period);
}

const advanceSchema = z.object({
  staffMemberId: z.string().uuid("Escolha o profissional."),
  amount: z.string().min(1, "Informe o valor."),
  date: zDate,
  note: z.string().max(200).optional(),
});

export async function registerAdvance(input: z.input<typeof advanceSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("commissions.manage");
    const data = parseInput(advanceSchema, input);
    const amountCents = parseCurrencyToCents(data.amount);
    if (amountCents <= 0) throw new ActionError("Informe o valor do vale.", { amount: "Informe o valor do vale." });
    const db = await getDb();
    const [staff] = await db
      .select({ id: staffMembers.id })
      .from(staffMembers)
      .where(and(eq(staffMembers.id, data.staffMemberId), eq(staffMembers.organizationId, ctx.organization.id)));
    if (!staff) throw new ActionError("Profissional não encontrado.");
    await db.insert(staffAdvances).values({
      organizationId: ctx.organization.id,
      staffMemberId: staff.id,
      amountCents,
      date: data.date,
      note: data.note || null,
      createdBy: ctx.user.id,
    });
    return undefined;
  }, "Vale registrado. Ele será descontado no próximo pagamento.");
}

export async function deleteAdvance(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("commissions.manage");
    const db = await getDb();
    const [adv] = await db.select().from(staffAdvances).where(and(eq(staffAdvances.id, id), eq(staffAdvances.organizationId, ctx.organization.id)));
    if (!adv) throw new ActionError("Vale não encontrado.");
    if (adv.payoutId) throw new ActionError("Este vale já foi descontado em um pagamento.");
    await db.delete(staffAdvances).where(eq(staffAdvances.id, id));
    return undefined;
  }, "Vale removido.");
}

const payoutSchema = z.object({
  staffMemberId: z.string().uuid(),
  from: zDate,
  to: zDate,
  paymentMethod: z.string().min(1, "Informe como foi pago.").max(40),
});

/** Fecha e paga as comissões pendentes do período, descontando os vales em aberto. */
export async function payCommissions(input: z.input<typeof payoutSchema>): Promise<ActionResult<{ netCents: number }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("commissions.manage");
    const data = parseInput(payoutSchema, input);
    if (data.from > data.to) throw new ActionError("Período inválido.");
    const orgId = ctx.organization.id;
    const start = zonedDateTime(data.from, "00:00");
    const end = new Date(zonedDateTime(data.to, "00:00").getTime() + 86_400_000);
    const db = await getDb();
    const net = await db.transaction(async (tx) => {
      const [staff] = await tx.select().from(staffMembers).where(and(eq(staffMembers.id, data.staffMemberId), eq(staffMembers.organizationId, orgId)));
      if (!staff) throw new ActionError("Profissional não encontrado.");
      const entries = await tx
        .select({ id: commissionEntries.id, amount: commissionEntries.amountCents })
        .from(commissionEntries)
        .where(
          and(
            eq(commissionEntries.staffMemberId, staff.id),
            eq(commissionEntries.status, "pending"),
            gte(commissionEntries.occurredAt, start),
            lt(commissionEntries.occurredAt, end),
          ),
        );
      const advances = await tx
        .select({ id: staffAdvances.id, amount: staffAdvances.amountCents })
        .from(staffAdvances)
        .where(and(eq(staffAdvances.staffMemberId, staff.id), isNull(staffAdvances.payoutId), lte(staffAdvances.date, data.to)));
      const gross = entries.reduce((n, e) => n + e.amount, 0);
      const adv = advances.reduce((n, a) => n + a.amount, 0);
      if (gross === 0 && adv === 0) throw new ActionError("Não há comissões pendentes neste período.");
      const netCents = gross - adv;
      if (netCents < 0) throw new ActionError(`Os vales (${formatCurrency(adv)}) superam a comissão do período (${formatCurrency(gross)}). Amplie o período.`);

      const [expense] = await tx
        .insert(expenses)
        .values({
          organizationId: orgId,
          category: "commissions",
          description: `Comissão de ${staff.fullName} (${data.from.split("-").reverse().join("/")} a ${data.to.split("-").reverse().join("/")})`,
          supplier: staff.fullName,
          amountCents: netCents,
          dueDate: todayISO(),
          paidAt: new Date(),
          status: "paid",
        })
        .returning({ id: expenses.id });
      const [payout] = await tx
        .insert(commissionPayouts)
        .values({
          organizationId: orgId,
          staffMemberId: staff.id,
          periodStart: data.from,
          periodEnd: data.to,
          grossCents: gross,
          advancesCents: adv,
          netCents,
          paymentMethod: data.paymentMethod,
          paidBy: ctx.user.id,
          expenseId: expense.id,
        })
        .returning({ id: commissionPayouts.id });
      for (const e of entries) await tx.update(commissionEntries).set({ status: "paid", payoutId: payout.id }).where(eq(commissionEntries.id, e.id));
      for (const a of advances) await tx.update(staffAdvances).set({ payoutId: payout.id }).where(eq(staffAdvances.id, a.id));
      await audit(tx, { organizationId: orgId, actorId: ctx.user.id, entityType: "commission_payout", entityId: payout.id, action: "paid", metadata: { gross, advances: adv, net: netCents } });
      return netCents;
    });
    return { netCents: net };
  });
}
