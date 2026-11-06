import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext, type AppContext } from "@/api/lib/auth/context";
import { getDb, type Tx } from "@/api/db";
import { appointments, clients, loyaltyCards, orderItems, orders, products, staffMembers } from "@/api/db/schema";
import { can, canCheckout } from "@/shared/permissions";
import { cancelOrderTx, closeOrderTx, createOrderTx, recomputeOrderTotals, servicePriceFor, subscriptionCoverage } from "@/api/modules/orders/server";

async function ownOrder(tx: Tx, ctx: AppContext, orderId: string, mustBeOpen = true) {
  const [order] = await tx.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.organizationId, ctx.organization.id)));
  if (!order) throw new ActionError("Comanda não encontrada.");
  if (mustBeOpen && order.status !== "open") throw new ActionError("Esta comanda já foi fechada.");
  if (ctx.role === "barber") {
    const items = await tx.select({ staff: orderItems.staffMemberId }).from(orderItems).where(eq(orderItems.orderId, orderId));
    const mine = items.length === 0 ? order.openedBy === ctx.user.id : items.every((i) => !i.staff || i.staff === ctx.staffMember?.id);
    if (!mine) throw new ActionError("Você só pode alterar as suas comandas.");
  }
  return order;
}


export async function openOrder(input: { clientId?: string | null; appointmentId?: string | null }): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("orders.manage");
    const orgId = ctx.organization.id;
    const db = await getDb();
    const id = await db.transaction(async (tx) => {
      let clientId = input.clientId ?? null;
      if (input.appointmentId) {
        const [appt] = await tx
          .select()
          .from(appointments)
          .where(and(eq(appointments.id, input.appointmentId), eq(appointments.organizationId, orgId)));
        if (!appt) throw new ActionError("Agendamento não encontrado.");
        if (ctx.role === "barber" && appt.staffMemberId !== ctx.staffMember?.id) throw new ActionError("Este agendamento é de outro barbeiro.");
        if (["cancelled", "no_show"].includes(appt.status)) throw new ActionError("Este agendamento foi cancelado ou teve falta.");
        clientId = appt.clientId;
        if (appt.status === "scheduled" || appt.status === "confirmed" || appt.status === "arrived") {
          await tx.update(appointments).set({ status: "in_progress" }).where(eq(appointments.id, appt.id));
        }
      } else if (clientId) {
        const [c] = await tx.select({ id: clients.id }).from(clients).where(and(eq(clients.id, clientId), eq(clients.organizationId, orgId), isNull(clients.deletedAt)));
        if (!c) throw new ActionError("Cliente não encontrado.");
      }
      return createOrderTx(tx, { organizationId: orgId, clientId, appointmentId: input.appointmentId ?? null, openedBy: ctx.user.id });
    });
    return { id };
  });
}

const addServiceSchema = z.object({ orderId: z.string().uuid(), serviceId: z.string().uuid(), staffMemberId: z.string().uuid().nullable() });

export async function addServiceItem(input: z.input<typeof addServiceSchema>): Promise<ActionResult<{ covered: boolean }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("orders.manage");
    const data = parseInput(addServiceSchema, input);
    const staffId = ctx.role === "barber" ? (ctx.staffMember?.id ?? null) : data.staffMemberId;
    const db = await getDb();
    const covered = await db.transaction(async (tx) => {
      const order = await ownOrder(tx, ctx, data.orderId);
      const { svc, priceCents } = await servicePriceFor(tx, data.serviceId, staffId);
      if (svc.organizationId !== ctx.organization.id) throw new ActionError("Serviço inválido.");
      if (staffId) {
        const [s] = await tx.select({ id: staffMembers.id }).from(staffMembers).where(and(eq(staffMembers.id, staffId), eq(staffMembers.organizationId, ctx.organization.id)));
        if (!s) throw new ActionError("Profissional inválido.");
      }
      const coverage = order.clientId ? await subscriptionCoverage(tx, order.clientId, svc.id) : null;
      await tx.insert(orderItems).values({
        organizationId: ctx.organization.id,
        orderId: order.id,
        itemType: "service",
        serviceId: svc.id,
        description: svc.name,
        staffMemberId: staffId,
        unitPriceCents: priceCents,
        totalCents: coverage ? 0 : priceCents,
        coveredBySubscription: !!coverage,
        clientSubscriptionId: coverage?.clientSubscriptionId ?? null,
      });
      await recomputeOrderTotals(tx, order.id);
      return !!coverage;
    });
    return { covered };
  });
}

const addProductSchema = z.object({
  orderId: z.string().uuid(),
  productId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(99),
  staffMemberId: z.string().uuid().nullable(),
});

export async function addProductItem(input: z.input<typeof addProductSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("orders.manage");
    const data = parseInput(addProductSchema, input);
    const db = await getDb();
    await db.transaction(async (tx) => {
      const order = await ownOrder(tx, ctx, data.orderId);
      const [p] = await tx.select().from(products).where(and(eq(products.id, data.productId), eq(products.organizationId, ctx.organization.id), isNull(products.deletedAt)));
      if (!p || !p.isActive) throw new ActionError("Produto indisponível.");
      await tx.insert(orderItems).values({
        organizationId: ctx.organization.id,
        orderId: order.id,
        itemType: "product",
        productId: p.id,
        description: p.name,
        staffMemberId: ctx.role === "barber" ? (ctx.staffMember?.id ?? null) : data.staffMemberId,
        quantity: data.quantity,
        unitPriceCents: p.priceCents,
        totalCents: p.priceCents * data.quantity,
      });
      await recomputeOrderTotals(tx, order.id);
    });
    return undefined;
  });
}

const updateItemSchema = z.object({
  itemId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(99),
  unitPriceCents: z.number().int().min(0),
  discountCents: z.number().int().min(0),
  staffMemberId: z.string().uuid().nullable(),
  coveredBySubscription: z.boolean(),
  loyaltyReward: z.boolean(),
});

export async function updateItem(input: z.input<typeof updateItemSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("orders.manage");
    const data = parseInput(updateItemSchema, input);
    const db = await getDb();
    let orderId = "";
    await db.transaction(async (tx) => {
      const [item] = await tx.select().from(orderItems).where(and(eq(orderItems.id, data.itemId), eq(orderItems.organizationId, ctx.organization.id)));
      if (!item) throw new ActionError("Item não encontrado.");
      const order = await ownOrder(tx, ctx, item.orderId);
      orderId = order.id;
      const gross = data.unitPriceCents * data.quantity;
      if (data.discountCents > gross) throw new ActionError("O desconto não pode ser maior que o valor do item.");
      const pct = gross > 0 ? (data.discountCents / gross) * 100 : 0;
      if (ctx.role !== "admin" && pct > ctx.settings.maxDiscountPercentStaff) {
        throw new ActionError(`Descontos acima de ${ctx.settings.maxDiscountPercentStaff}% só podem ser dados pela administração.`);
      }
      if (ctx.role !== "admin" && data.unitPriceCents !== item.unitPriceCents) {
        throw new ActionError("Somente a administração pode alterar o preço. Use desconto.");
      }

      let clientSubscriptionId = item.clientSubscriptionId;
      if (data.coveredBySubscription && !item.coveredBySubscription) {
        const coverage = order.clientId && item.serviceId ? await subscriptionCoverage(tx, order.clientId, item.serviceId) : null;
        if (!coverage) throw new ActionError("O clube do cliente não cobre este serviço agora.");
        clientSubscriptionId = coverage.clientSubscriptionId;
      }
      if (data.loyaltyReward && !item.loyaltyReward) {
        if (!ctx.settings.loyaltyEnabled) throw new ActionError("O cartão fidelidade está desativado.");
        if (item.itemType !== "service") throw new ActionError("A recompensa vale apenas para serviços.");
        if (ctx.settings.loyaltyRewardServiceId && item.serviceId !== ctx.settings.loyaltyRewardServiceId) {
          throw new ActionError("A recompensa do cartão fidelidade vale para outro serviço.");
        }
        const [card] = order.clientId ? await tx.select().from(loyaltyCards).where(eq(loyaltyCards.clientId, order.clientId)) : [];
        const used = (await tx.select({ id: orderItems.id }).from(orderItems).where(and(eq(orderItems.orderId, order.id), eq(orderItems.loyaltyReward, true)))).length;
        if (!card || card.rewardsAvailable <= used) throw new ActionError("O cliente não tem recompensa de fidelidade disponível.");
      }
      const free = data.coveredBySubscription || data.loyaltyReward;
      await tx
        .update(orderItems)
        .set({
          quantity: data.quantity,
          unitPriceCents: data.unitPriceCents,
          discountCents: free ? 0 : data.discountCents,
          totalCents: free ? 0 : gross - data.discountCents,
          staffMemberId: ctx.role === "barber" ? item.staffMemberId : data.staffMemberId,
          coveredBySubscription: data.coveredBySubscription,
          clientSubscriptionId: data.coveredBySubscription ? clientSubscriptionId : null,
          loyaltyReward: data.loyaltyReward,
        })
        .where(eq(orderItems.id, item.id));
      await recomputeOrderTotals(tx, order.id);
    });
    return undefined;
  });
}

export async function removeItem(itemId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("orders.manage");
    const db = await getDb();
    let orderId = "";
    await db.transaction(async (tx) => {
      const [item] = await tx.select().from(orderItems).where(and(eq(orderItems.id, itemId), eq(orderItems.organizationId, ctx.organization.id)));
      if (!item) throw new ActionError("Item não encontrado.");
      const order = await ownOrder(tx, ctx, item.orderId);
      orderId = order.id;
      await tx.delete(orderItems).where(eq(orderItems.id, itemId));
      await recomputeOrderTotals(tx, order.id);
    });
    return undefined;
  }, "Item removido.");
}

const adjustSchema = z.object({
  orderId: z.string().uuid(),
  discountCents: z.number().int().min(0),
  discountReason: z.string().max(200).optional(),
  tipCents: z.number().int().min(0).max(100_000_00),
  tipStaffId: z.string().uuid().nullable(),
  clientId: z.string().uuid().nullable().optional(),
});

export async function updateOrderAdjustments(input: z.input<typeof adjustSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("orders.manage");
    const data = parseInput(adjustSchema, input);
    const db = await getDb();
    await db.transaction(async (tx) => {
      const order = await ownOrder(tx, ctx, data.orderId);
      const subtotal = order.subtotalCents;
      if (data.discountCents > subtotal) throw new ActionError("O desconto não pode ser maior que o subtotal.");
      if (data.discountCents > 0 && !data.discountReason?.trim()) {
        throw new ActionError("Informe o motivo do desconto.", { discountReason: "Informe o motivo do desconto." });
      }
      const pct = subtotal > 0 ? (data.discountCents / subtotal) * 100 : 0;
      if (ctx.role !== "admin" && pct > ctx.settings.maxDiscountPercentStaff) {
        throw new ActionError(`Descontos acima de ${ctx.settings.maxDiscountPercentStaff}% só podem ser dados pela administração.`);
      }
      if (data.tipCents > 0 && !data.tipStaffId) throw new ActionError("Escolha quem recebe a gorjeta.");
      let clientId = order.clientId;
      if (data.clientId !== undefined && !order.appointmentId) {
        if (data.clientId) {
          const [c] = await tx.select({ id: clients.id }).from(clients).where(and(eq(clients.id, data.clientId), eq(clients.organizationId, ctx.organization.id)));
          if (!c) throw new ActionError("Cliente não encontrado.");
        }
        clientId = data.clientId;
      }
      await tx
        .update(orders)
        .set({
          discountCents: data.discountCents,
          discountReason: data.discountReason || null,
          tipCents: data.tipCents,
          tipStaffId: data.tipCents > 0 ? data.tipStaffId : null,
          clientId,
        })
        .where(eq(orders.id, order.id));
      await recomputeOrderTotals(tx, order.id);
    });
    return undefined;
  }, "Comanda atualizada.");
}

const closeSchema = z.object({
  orderId: z.string().uuid(),
  payments: z
    .array(
      z.object({
        paymentMethodId: z.string().uuid(),
        amountCents: z.number().int().min(0),
        receivedCents: z.number().int().min(0).nullable().optional(),
        installments: z.number().int().min(1).max(12).optional(),
      }),
    )
    .min(1, "Informe a forma de pagamento."),
  allowNegativeStock: z.boolean().optional(),
});

export async function closeOrder(input: z.input<typeof closeSchema>): Promise<ActionResult<{ number: number; totalCents: number }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("orders.manage");
    if (!canCheckout(ctx.role, ctx.settings)) throw new ActionError("Você não tem permissão para receber pagamentos.");
    const data = parseInput(closeSchema, input);
    if (data.allowNegativeStock && ctx.role !== "admin") throw new ActionError("Só a administração pode vender sem estoque.");
    const db = await getDb();
    const result = await db.transaction(async (tx) => {
      await ownOrder(tx, ctx, data.orderId);
      const r = await closeOrderTx(tx, {
        organizationId: ctx.organization.id,
        orderId: data.orderId,
        payments: data.payments,
        closedBy: ctx.user.id,
        allowNegativeStock: !!data.allowNegativeStock,
      });
      await audit(tx, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "order", entityId: data.orderId, action: "closed", metadata: { total: r.totalCents } });
      return r;
    });
    return { number: result.number, totalCents: result.totalCents };
  });
}

export async function cancelOrder(orderId: string, reason: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("orders.manage");
    if (!reason.trim()) throw new ActionError("Informe o motivo do cancelamento.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const order = await ownOrder(tx, ctx, orderId, false);
      if (order.status === "closed" && !can(ctx.role, "orders.cancel")) {
        throw new ActionError("Somente a administração pode cancelar uma comanda fechada.");
      }
      await cancelOrderTx(tx, { organizationId: ctx.organization.id, orderId, reason: reason.trim(), userId: ctx.user.id });
      await audit(tx, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "order", entityId: orderId, action: "cancelled", metadata: { reason, wasClosed: order.status === "closed" } });
    });
    return undefined;
  }, "Comanda cancelada. Pagamentos, comissões, estoque e selos foram estornados.");
}
