import "server-only";
import { and, asc, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { ActionError } from "@/api/lib/actions";
import type { Tx } from "@/api/db";
import {
  appointments,
  appointmentServices,
  cashSessions,
  clients,
  clientSubscriptions,
  commissionEntries,
  loyaltyCards,
  loyaltyTransactions,
  orderItems,
  orderPayments,
  orders,
  organizations,
  organizationSettings,
  paymentMethods,
  products,
  services,
  staffMembers,
  staffServices,
  stockMovements,
  subscriptionPlanServices,
  subscriptionPlans,
  subscriptionUsages,
} from "@/api/db/schema";
import { toISODate } from "@/shared/time";
import { stockOf } from "@/api/modules/products/queries";

export async function nextOrderNumber(tx: Tx, organizationId: string): Promise<number> {
  const [row] = await tx
    .update(organizations)
    .set({ nextOrderNumber: sql`${organizations.nextOrderNumber} + 1` })
    .where(eq(organizations.id, organizationId))
    .returning({ next: organizations.nextOrderNumber });
  return row.next - 1;
}

export async function openCashSession(tx: Tx, organizationId: string) {
  const [s] = await tx
    .select()
    .from(cashSessions)
    .where(and(eq(cashSessions.organizationId, organizationId), eq(cashSessions.status, "open")))
    .limit(1);
  return s ?? null;
}

/** Preço do serviço para o profissional (preço próprio, se houver). */
export async function servicePriceFor(tx: Tx, serviceId: string, staffMemberId: string | null) {
  const [svc] = await tx.select().from(services).where(eq(services.id, serviceId));
  if (!svc) throw new ActionError("Serviço não encontrado.");
  if (!staffMemberId) return { svc, priceCents: svc.priceCents };
  const [link] = await tx
    .select()
    .from(staffServices)
    .where(and(eq(staffServices.serviceId, serviceId), eq(staffServices.staffMemberId, staffMemberId)));
  return { svc, priceCents: link?.priceCents ?? svc.priceCents };
}

export type Coverage = { clientSubscriptionId: string; planName: string; used: number; limit: number | null } | null;

/**
 * O clube cobre este serviço para o cliente agora? Respeita assinatura ativa, serviços do plano,
 * quantidade por ciclo, intervalo mínimo entre usos e dias permitidos.
 */
export async function subscriptionCoverage(tx: Tx, clientId: string, serviceId: string, at = new Date()): Promise<Coverage> {
  const subs = await tx
    .select({ sub: clientSubscriptions, plan: subscriptionPlans })
    .from(clientSubscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, clientSubscriptions.planId))
    .where(and(eq(clientSubscriptions.clientId, clientId), inArray(clientSubscriptions.status, ["active", "past_due"])));
  const today = toISODate(at);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();

  for (const { sub, plan } of subs) {
    if (today < sub.currentPeriodStart || today > sub.currentPeriodEnd) continue;
    if (plan.allowedWeekdays?.length && !plan.allowedWeekdays.includes(weekday)) continue;
    const [included] = await tx
      .select()
      .from(subscriptionPlanServices)
      .where(and(eq(subscriptionPlanServices.planId, plan.id), eq(subscriptionPlanServices.serviceId, serviceId)));
    if (!included) continue;

    const [{ used }] = await tx
      .select({ used: count() })
      .from(subscriptionUsages)
      .where(
        and(
          eq(subscriptionUsages.clientSubscriptionId, sub.id),
          eq(subscriptionUsages.serviceId, serviceId),
          gte(subscriptionUsages.usedAt, new Date(`${sub.currentPeriodStart}T03:00:00Z`)),
        ),
      );
    if (included.quantityPerCycle !== null && used >= included.quantityPerCycle) continue;

    if (plan.minDaysBetweenUses > 0) {
      const [last] = await tx
        .select({ usedAt: subscriptionUsages.usedAt })
        .from(subscriptionUsages)
        .where(eq(subscriptionUsages.clientSubscriptionId, sub.id))
        .orderBy(desc(subscriptionUsages.usedAt))
        .limit(1);
      if (last && at.getTime() - last.usedAt.getTime() < plan.minDaysBetweenUses * 86_400_000) continue;
    }
    return { clientSubscriptionId: sub.id, planName: plan.name, used, limit: included.quantityPerCycle };
  }
  return null;
}

export async function recomputeOrderTotals(tx: Tx, orderId: string) {
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId));
  const subtotal = items.reduce((n, i) => n + i.totalCents, 0);
  const discount = Math.min(order.discountCents, subtotal);
  await tx
    .update(orders)
    .set({ subtotalCents: subtotal, discountCents: discount, totalCents: subtotal - discount + order.tipCents })
    .where(eq(orders.id, orderId));
}

/** Cria a comanda; vinda de um agendamento, já traz os serviços e o barbeiro. */
export async function createOrderTx(
  tx: Tx,
  input: { organizationId: string; clientId: string | null; appointmentId: string | null; openedBy: string },
) {
  if (input.appointmentId) {
    const [existing] = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.appointmentId, input.appointmentId), eq(orders.status, "open")));
    if (existing) return existing.id;
  }
  const number = await nextOrderNumber(tx, input.organizationId);
  const session = await openCashSession(tx, input.organizationId);
  const [order] = await tx
    .insert(orders)
    .values({
      organizationId: input.organizationId,
      number,
      clientId: input.clientId,
      appointmentId: input.appointmentId,
      openedBy: input.openedBy,
      cashSessionId: session?.id ?? null,
    })
    .returning();

  if (input.appointmentId) {
    const [appt] = await tx.select().from(appointments).where(eq(appointments.id, input.appointmentId));
    const svcRows = await tx
      .select({ link: appointmentServices, name: services.name })
      .from(appointmentServices)
      .innerJoin(services, eq(services.id, appointmentServices.serviceId))
      .where(eq(appointmentServices.appointmentId, input.appointmentId))
      .orderBy(asc(appointmentServices.sortOrder));
    for (const s of svcRows) {
      const coverage = appt.clientId ? await subscriptionCoverage(tx, appt.clientId, s.link.serviceId) : null;
      await tx.insert(orderItems).values({
        organizationId: input.organizationId,
        orderId: order.id,
        itemType: "service",
        serviceId: s.link.serviceId,
        description: s.name,
        staffMemberId: appt.staffMemberId,
        unitPriceCents: s.link.priceCents,
        totalCents: coverage ? 0 : s.link.priceCents,
        coveredBySubscription: !!coverage,
        clientSubscriptionId: coverage?.clientSubscriptionId ?? null,
      });
    }
    await tx.update(appointments).set({ orderId: order.id }).where(eq(appointments.id, input.appointmentId));
    await recomputeOrderTotals(tx, order.id);
  }
  return order.id;
}

type PaymentInput = { paymentMethodId: string; amountCents: number; receivedCents?: number | null; installments?: number };

/** Fecha a comanda numa única transação: pagamentos, taxas, comissões, estoque, clube, fidelidade e cliente. */
export async function closeOrderTx(
  tx: Tx,
  input: { organizationId: string; orderId: string; payments: PaymentInput[]; closedBy: string; allowNegativeStock: boolean },
) {
  const orgId = input.organizationId;
  const [order] = await tx.select().from(orders).where(and(eq(orders.id, input.orderId), eq(orders.organizationId, orgId)));
  if (!order) throw new ActionError("Comanda não encontrada.");
  if (order.status !== "open") throw new ActionError("Esta comanda já foi fechada.");
  const [settings] = await tx.select().from(organizationSettings).where(eq(organizationSettings.organizationId, orgId));

  const session = await openCashSession(tx, orgId);
  if (settings.requireOpenCash && !session) throw new ActionError("Abra o caixa para receber pagamentos.");

  await recomputeOrderTotals(tx, order.id);
  const [fresh] = await tx.select().from(orders).where(eq(orders.id, order.id));
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  if (items.length === 0 && fresh.tipCents === 0) throw new ActionError("Adicione pelo menos um item à comanda.");

  // Pagamentos
  const methods = await tx.select().from(paymentMethods).where(eq(paymentMethods.organizationId, orgId));
  const paid = input.payments.filter((p) => p.amountCents > 0);
  const paidTotal = paid.reduce((n, p) => n + p.amountCents, 0);
  if (paidTotal !== fresh.totalCents) {
    throw new ActionError(`A soma dos pagamentos (${(paidTotal / 100).toFixed(2).replace(".", ",")}) precisa ser igual ao total da comanda.`);
  }
  let feesTotal = 0;
  for (const p of paid) {
    const m = methods.find((x) => x.id === p.paymentMethodId && x.isActive);
    if (!m) throw new ActionError("Forma de pagamento inválida.");
    let change = 0;
    if (m.kind === "cash" && p.receivedCents) {
      if (p.receivedCents < p.amountCents) throw new ActionError("O valor recebido em dinheiro é menor que o valor a pagar.");
      change = p.receivedCents - p.amountCents;
    }
    const fee = Math.round((p.amountCents * m.feePercent) / 100) + (m.fixedFeeCents ?? 0);
    feesTotal += fee;
    await tx.insert(orderPayments).values({
      organizationId: orgId,
      orderId: order.id,
      paymentMethodId: m.id,
      amountCents: p.amountCents,
      feeCents: fee,
      installments: p.installments ?? 1,
      receivedCents: p.receivedCents ?? null,
      changeCents: change,
    });
  }

  // Desconto da comanda e taxas distribuídos proporcionalmente entre os itens (base da comissão).
  const itemsTotal = items.reduce((n, i) => n + i.totalCents, 0);
  const share = (i: (typeof items)[number], amount: number) => (itemsTotal > 0 ? Math.round((amount * i.totalCents) / itemsTotal) : 0);
  const nonTipTotal = fresh.totalCents - fresh.tipCents;
  const feesOnItems = fresh.totalCents > 0 ? Math.round((feesTotal * nonTipTotal) / fresh.totalCents) : 0;

  const staffIds = [...new Set(items.map((i) => i.staffMemberId).filter(Boolean) as string[])];
  const staffRows = staffIds.length ? await tx.select().from(staffMembers).where(inArray(staffMembers.id, staffIds)) : [];
  const svcIds = items.map((i) => i.serviceId).filter(Boolean) as string[];
  const svcRows = svcIds.length ? await tx.select().from(services).where(inArray(services.id, svcIds)) : [];
  const prodIds = items.map((i) => i.productId).filter(Boolean) as string[];
  const prodRows = prodIds.length ? await tx.select().from(products).where(inArray(products.id, prodIds)) : [];

  for (const item of items) {
    const staff = staffRows.find((s) => s.id === item.staffMemberId);
    let percent: number | null = null;
    let amount = 0;
    let base = item.totalCents - share(item, fresh.discountCents);
    if (settings.commissionBase === "net_of_fees") base -= share(item, feesOnItems);
    base = Math.max(0, base);

    if (item.itemType === "service" && staff) {
      const svc = svcRows.find((s) => s.id === item.serviceId);
      if (item.coveredBySubscription) {
        if (settings.subscriptionCommissionMode === "fixed") amount = staff.subscriptionCommissionCents ?? settings.subscriptionCommissionValue;
        else amount = Math.round((item.unitPriceCents * settings.subscriptionCommissionValue) / 100);
        base = item.unitPriceCents;
      } else {
        percent = svc?.commissionPercent ?? staff.commissionServicePercent;
        amount = Math.round((base * percent) / 100);
      }
    } else if (item.itemType === "product" && staff) {
      const prod = prodRows.find((p) => p.id === item.productId);
      percent = prod?.commissionPercent ?? staff.commissionProductPercent;
      amount = Math.round((base * percent) / 100);
    }

    if (staff && amount > 0) {
      await tx.insert(commissionEntries).values({
        organizationId: orgId,
        staffMemberId: staff.id,
        orderItemId: item.id,
        orderId: order.id,
        type: item.coveredBySubscription ? "subscription" : item.itemType,
        baseCents: base,
        percent,
        amountCents: amount,
      });
    }
    await tx.update(orderItems).set({ commissionPercent: percent, commissionCents: amount }).where(eq(orderItems.id, item.id));

    // Estoque
    if (item.itemType === "product" && item.productId) {
      const available = await stockOf(tx, item.productId);
      if (available - item.quantity < 0 && !input.allowNegativeStock) {
        throw new ActionError(`Estoque insuficiente de “${item.description}” (há ${available}). Confirme para vender mesmo assim.`, {
          negativeStock: "1",
        });
      }
      await tx.insert(stockMovements).values({
        organizationId: orgId,
        productId: item.productId,
        type: "sale",
        quantity: -item.quantity,
        orderItemId: item.id,
        reason: `Comanda #${order.number}`,
        createdBy: input.closedBy,
      });
    }

    // Clube: confirma o uso (revalida a cobertura no momento do fechamento).
    if (item.coveredBySubscription && item.serviceId && order.clientId) {
      const coverage = await subscriptionCoverage(tx, order.clientId, item.serviceId);
      if (!coverage || coverage.clientSubscriptionId !== item.clientSubscriptionId) {
        throw new ActionError(`O clube não cobre mais “${item.description}” agora. Remova a cobertura e cobre o valor normal.`);
      }
      await tx.insert(subscriptionUsages).values({
        organizationId: orgId,
        clientSubscriptionId: coverage.clientSubscriptionId,
        orderItemId: item.id,
        serviceId: item.serviceId,
      });
    }
  }

  // Gorjeta: 100% para o profissional (se configurado).
  if (fresh.tipCents > 0 && fresh.tipStaffId && settings.tipsToBarber) {
    await tx.insert(commissionEntries).values({
      organizationId: orgId,
      staffMemberId: fresh.tipStaffId,
      orderId: order.id,
      type: "tip",
      baseCents: fresh.tipCents,
      amountCents: fresh.tipCents,
    });
  }

  // Fidelidade
  if (order.clientId && settings.loyaltyEnabled) {
    const redeemed = items.filter((i) => i.loyaltyReward).length;
    const [card] = await tx.select().from(loyaltyCards).where(eq(loyaltyCards.clientId, order.clientId));
    let stamps = card?.stamps ?? 0;
    let rewards = card?.rewardsAvailable ?? 0;
    if (redeemed) {
      if (rewards < redeemed) throw new ActionError("O cliente não tem recompensa de fidelidade disponível.");
      rewards -= redeemed;
      await tx.insert(loyaltyTransactions).values({ organizationId: orgId, clientId: order.clientId, orderId: order.id, type: "redeem", stamps: redeemed });
    }
    const hasService = items.some((i) => i.itemType === "service");
    if (hasService && nonTipTotal >= settings.loyaltyMinAmountCents) {
      stamps += 1;
      await tx.insert(loyaltyTransactions).values({ organizationId: orgId, clientId: order.clientId, orderId: order.id, type: "earn", stamps: 1 });
      if (stamps >= settings.loyaltyStampsRequired) {
        stamps -= settings.loyaltyStampsRequired;
        rewards += 1;
      }
    }
    if (card) await tx.update(loyaltyCards).set({ stamps, rewardsAvailable: rewards }).where(eq(loyaltyCards.id, card.id));
    else await tx.insert(loyaltyCards).values({ organizationId: orgId, clientId: order.clientId, stamps, rewardsAvailable: rewards });
  }

  const closedAt = new Date();
  await tx
    .update(orders)
    .set({ status: "closed", closedAt, closedBy: input.closedBy, cashSessionId: session?.id ?? fresh.cashSessionId })
    .where(eq(orders.id, order.id));

  if (order.appointmentId) {
    await tx.update(appointments).set({ status: "completed", orderId: order.id }).where(eq(appointments.id, order.appointmentId));
  }

  // Estatísticas do cliente
  if (order.clientId) await refreshClientStats(tx, order.clientId);

  return { number: order.number, totalCents: fresh.totalCents, change: 0 };
}

/** Recalcula visitas, total gasto, última visita e frequência média do cliente. */
export async function refreshClientStats(tx: Tx, clientId: string) {
  const closed = await tx
    .select({ closedAt: orders.closedAt, total: orders.totalCents, tip: orders.tipCents, hasService: sql<boolean>`exists (select 1 from ${orderItems} oi where oi.order_id = "orders"."id" and oi.item_type = 'service')` })
    .from(orders)
    .where(and(eq(orders.clientId, clientId), eq(orders.status, "closed")))
    .orderBy(asc(orders.closedAt));
  const visits = closed.filter((o) => o.hasService && o.closedAt);
  const totalSpent = closed.reduce((n, o) => n + o.total - o.tip, 0);
  const last = visits.at(-1)?.closedAt ?? null;
  const recent = visits.slice(-7).map((v) => v.closedAt!.getTime());
  let avg: number | null = null;
  if (recent.length >= 2) {
    const gaps = recent.slice(1).map((t, i) => (t - recent[i]) / 86_400_000);
    avg = Math.max(1, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length));
  }
  await tx
    .update(clients)
    .set({ visitsCount: visits.length, totalSpentCents: totalSpent, lastVisitAt: last, avgReturnDays: avg })
    .where(eq(clients.id, clientId));
}

/** Cancela uma comanda fechada desfazendo tudo (somente administração). */
export async function cancelOrderTx(tx: Tx, input: { organizationId: string; orderId: string; reason: string; userId: string }) {
  const [order] = await tx.select().from(orders).where(and(eq(orders.id, input.orderId), eq(orders.organizationId, input.organizationId)));
  if (!order) throw new ActionError("Comanda não encontrada.");
  if (order.status === "cancelled") throw new ActionError("Esta comanda já está cancelada.");

  if (order.status === "closed") {
    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    await tx.update(commissionEntries).set({ status: "reversed" }).where(eq(commissionEntries.orderId, order.id));
    for (const item of items) {
      if (item.itemType === "product" && item.productId) {
        await tx.insert(stockMovements).values({
          organizationId: input.organizationId,
          productId: item.productId,
          type: "sale_reversal",
          quantity: item.quantity,
          orderItemId: item.id,
          reason: `Cancelamento da comanda #${order.number}`,
          createdBy: input.userId,
        });
      }
    }
    if (items.length) {
      await tx.delete(subscriptionUsages).where(inArray(subscriptionUsages.orderItemId, items.map((i) => i.id)));
    }
    if (order.clientId) {
      const txs = await tx.select().from(loyaltyTransactions).where(eq(loyaltyTransactions.orderId, order.id));
      const earned = txs.filter((t) => t.type === "earn").reduce((n, t) => n + t.stamps, 0);
      const redeemed = txs.filter((t) => t.type === "redeem").reduce((n, t) => n + t.stamps, 0);
      if (earned || redeemed) {
        const [card] = await tx.select().from(loyaltyCards).where(eq(loyaltyCards.clientId, order.clientId));
        const [cfg] = await tx
          .select({ required: organizationSettings.loyaltyStampsRequired })
          .from(organizationSettings)
          .where(eq(organizationSettings.organizationId, input.organizationId));
        if (card) {
          let stamps = card.stamps - earned;
          let rewards = card.rewardsAvailable + redeemed;
          if (stamps < 0) {
            // O selo estornado tinha completado um cartão: desfaz a recompensa gerada.
            rewards = Math.max(0, rewards - 1);
            stamps += cfg?.required ?? 10;
          }
          await tx.update(loyaltyCards).set({ stamps: Math.max(0, stamps), rewardsAvailable: rewards }).where(eq(loyaltyCards.id, card.id));
        }
        await tx.insert(loyaltyTransactions).values({
          organizationId: input.organizationId,
          clientId: order.clientId,
          orderId: order.id,
          type: "reversal",
          stamps: earned - redeemed,
        });
      }
    }
    await tx.delete(orderPayments).where(eq(orderPayments.orderId, order.id));
    if (order.appointmentId) {
      await tx.update(appointments).set({ status: "in_progress" }).where(eq(appointments.id, order.appointmentId));
    }
  } else if (order.appointmentId) {
    await tx.update(appointments).set({ orderId: null }).where(eq(appointments.id, order.appointmentId));
  }

  await tx.update(orders).set({ status: "cancelled", cancelReason: input.reason }).where(eq(orders.id, order.id));
  if (order.clientId) await refreshClientStats(tx, order.clientId);
}
