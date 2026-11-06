import "server-only";
import { and, eq, gt, gte, isNotNull, isNull, lt, ne, sql } from "drizzle-orm";
import { getDb, type Db, type Tx } from "@/api/db";
import {
  appointments,
  cashSessions,
  clients,
  expenses,
  loyaltyCards,
  loyaltyTransactions,
  notifications,
  organizationSettings,
  products,
  saasSubscriptions,
  stockMovements,
} from "@/api/db/schema";
import { notifyRoles } from "@/api/lib/notify";
import { purgeExpiredRateLimits } from "@/api/lib/rate-limit";
import { todayISO, zonedDateTime } from "@/shared/time";
import { addDaysISO, addMonthsISO } from "@/api/modules/club/periods";
import { syncOrganizationSubscriptions } from "@/api/modules/club/server";

const EVERY_MS = 12 * 60 * 60 * 1000;

/** Roda a manutenção diária se a última foi há mais de 12 horas (chamada ao abrir o painel). */
export async function maybeRunMaintenance(organizationId: string, lastRunAt: Date | null) {
  if (lastRunAt && Date.now() - lastRunAt.getTime() < EVERY_MS) return;
  try {
    await runMaintenance(organizationId);
  } catch (e) {
    console.error("[manutenção]", e);
  }
}

export type MaintenanceReport = { subscriptions: number; expenses: number; expiredCards: number; notices: number };

/** Tarefas diárias: clube, despesas recorrentes, selos vencidos e avisos. Seguro para rodar várias vezes. */
export async function runMaintenance(organizationId: string): Promise<MaintenanceReport> {
  const db = await getDb();
  const now = new Date();
  // Marca primeiro para que duas abas abertas ao mesmo tempo não rodem em dobro.
  const [claimed] = await db
    .update(organizationSettings)
    .set({ lastMaintenanceAt: now })
    .where(
      and(
        eq(organizationSettings.organizationId, organizationId),
        sql`(${organizationSettings.lastMaintenanceAt} is null or ${organizationSettings.lastMaintenanceAt} < ${new Date(now.getTime() - 60_000)})`,
      ),
    )
    .returning();
  if (!claimed) return { subscriptions: 0, expenses: 0, expiredCards: 0, notices: 0 };

  const subscriptions = await db.transaction((tx) => syncOrganizationSubscriptions(tx, organizationId));
  const createdExpenses = await db.transaction((tx) => repeatRecurringExpenses(tx, organizationId));
  const expiredCards = claimed.loyaltyEnabled ? await db.transaction((tx) => expireLoyalty(tx, organizationId, claimed.loyaltyValidityMonths)) : 0;
  const notices = await dailyNotices(db, organizationId);
  await purgeExpiredRateLimits();
  return { subscriptions: Number(subscriptions ?? 0), expenses: createdExpenses, expiredCards, notices };
}

/** Despesa recorrente: garante a cópia do mês seguinte quando a última da série vence neste mês (ou antes). */
async function repeatRecurringExpenses(tx: Tx, organizationId: string): Promise<number> {
  const today = todayISO();
  const nextMonthFirst = addMonthsISO(`${today.slice(0, 7)}-01`, 1);
  const recurring = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.organizationId, organizationId), eq(expenses.isRecurring, true), ne(expenses.status, "cancelled")));
  // Série = mesma categoria + descrição; vale a última.
  const latest = new Map<string, (typeof recurring)[number]>();
  for (const e of recurring) {
    const key = `${e.category}|${e.description.trim().toLowerCase()}`;
    const cur = latest.get(key);
    if (!cur || e.dueDate > cur.dueDate) latest.set(key, e);
  }
  let created = 0;
  for (const e of latest.values()) {
    let due = e.dueDate;
    let guard = 0;
    while (due < nextMonthFirst && guard++ < 12) {
      due = addMonthsISO(due, 1);
      await tx.insert(expenses).values({
        organizationId,
        category: e.category,
        description: e.description,
        supplier: e.supplier,
        amountCents: e.amountCents,
        dueDate: due,
        status: "pending",
        isRecurring: true,
        isDemo: e.isDemo,
      });
      created++;
    }
    // Só a última cópia continua marcada como recorrente (evita que a série se duplique).
    if (due !== e.dueDate) await tx.update(expenses).set({ isRecurring: false }).where(eq(expenses.id, e.id));
  }
  return created;
}

/** Selos vencem quando o cliente não ganha nenhum selo dentro do prazo de validade. */
async function expireLoyalty(tx: Tx, organizationId: string, validityMonths: number): Promise<number> {
  if (!validityMonths) return 0;
  const limit = zonedDateTime(addMonthsISO(todayISO(), -validityMonths), "00:00");
  const stale = await tx
    .select({ id: loyaltyCards.id, clientId: loyaltyCards.clientId, stamps: loyaltyCards.stamps })
    .from(loyaltyCards)
    .where(
      and(
        eq(loyaltyCards.organizationId, organizationId),
        gt(loyaltyCards.stamps, 0),
        sql`not exists (select 1 from ${loyaltyTransactions} t where t.client_id = "loyalty_cards"."client_id" and t.type = 'earn' and t.created_at >= ${limit})`,
      ),
    );
  for (const c of stale) {
    await tx.update(loyaltyCards).set({ stamps: 0 }).where(eq(loyaltyCards.id, c.id));
    await tx.insert(loyaltyTransactions).values({ organizationId, clientId: c.clientId, type: "expire", stamps: -c.stamps });
  }
  return stale.length;
}

/** Avisos do dia (um de cada tipo por dia). */
async function dailyNotices(db: Db, organizationId: string): Promise<number> {
  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);
  const startToday = zonedDateTime(today, "00:00");
  let sent = 0;

  async function once(type: string, roles: ("admin" | "receptionist")[], title: string, body: string, link: string) {
    const [already] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.organizationId, organizationId), eq(notifications.type, type), gte(notifications.createdAt, startToday)))
      .limit(1);
    if (already) return;
    await notifyRoles(db, organizationId, roles, { type, title, body, link });
    sent++;
  }

  const [[unconfirmed], [birthdays], lowStock, [oldCash], [saas]] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(
        and(
          eq(appointments.organizationId, organizationId),
          eq(appointments.status, "scheduled"),
          gte(appointments.startsAt, zonedDateTime(tomorrow, "00:00")),
          lt(appointments.startsAt, zonedDateTime(addDaysISO(tomorrow, 1), "00:00")),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(clients)
      .where(
        and(
          eq(clients.organizationId, organizationId),
          isNull(clients.deletedAt),
          isNotNull(clients.birthDate),
          sql`to_char(${clients.birthDate}, 'MM-DD') = ${today.slice(5)}`,
        ),
      ),
    db
      .select({
        name: products.name,
        minStock: products.minStock,
        stock: sql<number>`coalesce((select sum(m.quantity) from ${stockMovements} m where m.product_id = "products"."id"), 0)::int`,
      })
      .from(products)
      .where(and(eq(products.organizationId, organizationId), eq(products.isActive, true), isNull(products.deletedAt), gt(products.minStock, 0))),
    db
      .select({ openedAt: cashSessions.openedAt })
      .from(cashSessions)
      .where(and(eq(cashSessions.organizationId, organizationId), eq(cashSessions.status, "open"), lt(cashSessions.openedAt, startToday)))
      .limit(1),
    db.select().from(saasSubscriptions).where(eq(saasSubscriptions.organizationId, organizationId)),
  ]);

  if (unconfirmed.n > 0) {
    await once(
      "unconfirmed_tomorrow",
      ["admin", "receptionist"],
      `${unconfirmed.n} agendamento(s) de amanhã sem confirmação`,
      "Envie os lembretes pelo WhatsApp para reduzir as faltas.",
      "/app/comunicacao",
    );
  }
  if (birthdays.n > 0) {
    await once("birthdays", ["admin", "receptionist"], `${birthdays.n} cliente(s) fazem aniversário hoje`, "Que tal mandar os parabéns?", "/app/comunicacao");
  }
  const low = lowStock.filter((p) => Number(p.stock) <= p.minStock);
  if (low.length) {
    await once(
      "low_stock",
      ["admin"],
      `${low.length} produto(s) com estoque baixo`,
      low.slice(0, 5).map((p) => `${p.name} (${p.stock})`).join(", "),
      "/app/produtos",
    );
  }
  if (oldCash) {
    await once("cash_left_open", ["admin", "receptionist"], "O caixa de um dia anterior continua aberto", "Feche o caixa para conferir os valores.", "/app/caixa");
  }
  if (saas?.status === "trialing" && saas.trialEndsAt) {
    const days = Math.ceil((saas.trialEndsAt.getTime() - Date.now()) / 86_400_000);
    if (days >= 0 && days <= 3) {
      await once(
        "trial_ending",
        ["admin"],
        days === 0 ? "Seu teste grátis termina hoje" : `Seu teste grátis termina em ${days} dia(s)`,
        "Escolha um plano para continuar usando o Navalha sem interrupção.",
        "/app/configuracoes/assinatura",
      );
    }
  }
  return sent;
}
