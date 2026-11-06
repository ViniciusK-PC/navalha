import "server-only";
import { and, asc, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/api/db";
import {
  appointments,
  clients,
  clientSubscriptions,
  commissionEntries,
  orderItems,
  orderPayments,
  orders,
  paymentMethods,
  products,
  reviews,
  services,
  staffMembers,
  stockMovements,
  subscriptionCharges,
  subscriptionPlans,
  subscriptionUsages,
} from "@/api/db/schema";
import { formatCurrency } from "@/shared/format";
import { clientSourceLabels } from "@/shared/schemas/clients";
import { addDaysISO } from "@/api/modules/club/periods";
import { occupancy } from "@/api/modules/dashboard/queries";
import { zonedDateTime } from "@/shared/time";
import type { Report } from "@/shared/report-types";

export type Period = { from: string; to: string };
const TZ = "America/Sao_Paulo";
const bounds = (p: Period) => ({ start: zonedDateTime(p.from, "00:00"), end: zonedDateTime(addDaysISO(p.to, 1), "00:00") });
const daysIn = (p: Period) => Math.round((new Date(`${p.to}T12:00:00Z`).getTime() - new Date(`${p.from}T12:00:00Z`).getTime()) / 86_400_000) + 1;
const previous = (p: Period): Period => ({ from: addDaysISO(p.from, -daysIn(p)), to: addDaysISO(p.from, -1) });
const pct = (a: number, b: number) => (b > 0 ? a / b : null);
const fmtPct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
const delta = (cur: number, base: number) => (base > 0 ? (cur - base) / base : null);

/** Agrupamento automático do eixo do tempo: dia (até 45 dias), semana (até 6 meses) ou mês. */
function bucketSql(col: unknown, p: Period) {
  const n = daysIn(p);
  if (n <= 45) return sql<string>`to_char(${col} at time zone ${TZ}, 'YYYY-MM-DD')`;
  if (n <= 186) return sql<string>`to_char(date_trunc('week', ${col} at time zone ${TZ}), 'YYYY-MM-DD')`;
  return sql<string>`to_char(${col} at time zone ${TZ}, 'YYYY-MM')`;
}
function bucketLabel(key: string) {
  if (key.length === 7) return `${key.slice(5)}/${key.slice(2, 4)}`;
  return `${key.slice(8)}/${key.slice(5, 7)}`;
}

async function revenueTotals(orgId: string, p: Period) {
  const db = await getDb();
  const { start, end } = bounds(p);
  const [[o], [c]] = await Promise.all([
    db
      .select({ total: sql<number>`coalesce(sum(${orders.totalCents} - ${orders.tipCents}), 0)::int`, n: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(eq(orders.organizationId, orgId), eq(orders.status, "closed"), gte(orders.closedAt, start), lt(orders.closedAt, end))),
    db
      .select({ total: sql<number>`coalesce(sum(${subscriptionCharges.amountCents}), 0)::int` })
      .from(subscriptionCharges)
      .where(and(eq(subscriptionCharges.organizationId, orgId), eq(subscriptionCharges.status, "paid"), gte(subscriptionCharges.paidAt, start), lt(subscriptionCharges.paidAt, end))),
  ]);
  const orderTotal = Number(o.total);
  return { orders: orderTotal, club: Number(c.total), total: orderTotal + Number(c.total), count: Number(o.n), ticket: Number(o.n) ? Math.round(orderTotal / Number(o.n)) : 0 };
}

// ---------------------------------------------------------------- Faturamento
export async function revenueReport(orgId: string, p: Period): Promise<Report> {
  const db = await getDb();
  const { start, end } = bounds(p);
  const closed = and(eq(orders.organizationId, orgId), eq(orders.status, "closed"), gte(orders.closedAt, start), lt(orders.closedAt, end));
  const [cur, prev, series, club, byStaff, byService, byProduct, byMethod] = await Promise.all([
    revenueTotals(orgId, p),
    revenueTotals(orgId, previous(p)),
    db
      .select({
        k: bucketSql(orders.closedAt, p),
        services: sql<number>`coalesce(sum(case when ${orderItems.itemType} = 'service' then ${orderItems.totalCents} else 0 end), 0)::int`,
        products: sql<number>`coalesce(sum(case when ${orderItems.itemType} = 'product' then ${orderItems.totalCents} else 0 end), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(closed)
      .groupBy(sql`1`),
    db
      .select({ k: bucketSql(subscriptionCharges.paidAt, p), total: sql<number>`sum(${subscriptionCharges.amountCents})::int` })
      .from(subscriptionCharges)
      .where(and(eq(subscriptionCharges.organizationId, orgId), eq(subscriptionCharges.status, "paid"), gte(subscriptionCharges.paidAt, start), lt(subscriptionCharges.paidAt, end)))
      .groupBy(sql`1`),
    db
      .select({ name: staffMembers.fullName, total: sql<number>`sum(${orderItems.totalCents})::int`, n: sql<number>`count(distinct ${orders.id})::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .innerJoin(staffMembers, eq(staffMembers.id, orderItems.staffMemberId))
      .where(closed)
      .groupBy(staffMembers.fullName),
    db
      .select({ name: orderItems.description, total: sql<number>`sum(${orderItems.totalCents})::int`, n: sql<number>`sum(${orderItems.quantity})::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(closed, eq(orderItems.itemType, "service")))
      .groupBy(orderItems.description),
    db
      .select({ name: orderItems.description, total: sql<number>`sum(${orderItems.totalCents})::int`, n: sql<number>`sum(${orderItems.quantity})::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(closed, eq(orderItems.itemType, "product")))
      .groupBy(orderItems.description),
    db
      .select({ name: paymentMethods.label, total: sql<number>`sum(${orderPayments.amountCents} - ${orderPayments.changeCents})::int`, fees: sql<number>`sum(${orderPayments.feeCents})::int` })
      .from(orderPayments)
      .innerJoin(orders, eq(orders.id, orderPayments.orderId))
      .innerJoin(paymentMethods, eq(paymentMethods.id, orderPayments.paymentMethodId))
      .where(closed)
      .groupBy(paymentMethods.label),
  ]);
  const keys = [...new Set([...series.map((s) => s.k), ...club.map((c) => c.k)])].sort();
  const rows = keys.map((k) => {
    const s = series.find((x) => x.k === k);
    const c = club.find((x) => x.k === k);
    const sv = Number(s?.services ?? 0);
    const pr = Number(s?.products ?? 0);
    const cl = Number(c?.total ?? 0);
    return { periodo: bucketLabel(k), servicos: sv, produtos: pr, clube: cl, total: sv + pr + cl };
  });
  const sortDesc = <T extends { total: number }>(a: T[]) => [...a].sort((x, y) => Number(y.total) - Number(x.total));
  return {
    kpis: [
      { label: "Faturamento", value: formatCurrency(cur.total), delta: delta(cur.total, prev.total), hint: "vs. período anterior" },
      { label: "Comandas fechadas", value: String(cur.count), delta: delta(cur.count, prev.count) },
      { label: "Ticket médio", value: formatCurrency(cur.ticket), delta: delta(cur.ticket, prev.ticket) },
      { label: "Clube de assinatura", value: formatCurrency(cur.club), delta: delta(cur.club, prev.club) },
    ],
    charts: [
      {
        type: "bars",
        title: "Faturamento no período",
        data: rows.map((r) => ({ periodo: r.periodo, Serviços: r.servicos, Produtos: r.produtos, Clube: r.clube })),
        xKey: "periodo",
        series: [
          { key: "Serviços", label: "Serviços" },
          { key: "Produtos", label: "Produtos" },
          { key: "Clube", label: "Clube" },
        ],
        money: true,
        stacked: true,
        wide: true,
      },
      { type: "donut", title: "Por forma de pagamento", data: sortDesc(byMethod).map((m) => ({ label: m.name, value: Number(m.total) })) },
      { type: "donut", title: "Por barbeiro", data: sortDesc(byStaff).map((m) => ({ label: m.name, value: Number(m.total) })) },
    ],
    tables: [
      {
        title: "Faturamento por período",
        file: "faturamento-por-periodo",
        columns: [
          { key: "periodo", label: "Período" },
          { key: "servicos", label: "Serviços", format: "money" },
          { key: "produtos", label: "Produtos", format: "money" },
          { key: "clube", label: "Clube", format: "money" },
          { key: "total", label: "Total", format: "money" },
        ],
        rows,
      },
      {
        title: "Por barbeiro",
        file: "faturamento-por-barbeiro",
        columns: [
          { key: "nome", label: "Barbeiro" },
          { key: "comandas", label: "Comandas", format: "int" },
          { key: "total", label: "Faturamento", format: "money" },
          { key: "ticket", label: "Ticket médio", format: "money" },
        ],
        rows: sortDesc(byStaff).map((s) => ({ nome: s.name, comandas: Number(s.n), total: Number(s.total), ticket: Number(s.n) ? Math.round(Number(s.total) / Number(s.n)) : 0 })),
      },
      {
        title: "Por serviço",
        file: "faturamento-por-servico",
        columns: [
          { key: "nome", label: "Serviço" },
          { key: "qtd", label: "Quantidade", format: "int" },
          { key: "total", label: "Faturamento", format: "money" },
        ],
        rows: sortDesc(byService).map((s) => ({ nome: s.name, qtd: Number(s.n), total: Number(s.total) })),
      },
      {
        title: "Por produto",
        file: "faturamento-por-produto",
        columns: [
          { key: "nome", label: "Produto" },
          { key: "qtd", label: "Quantidade", format: "int" },
          { key: "total", label: "Faturamento", format: "money" },
        ],
        rows: sortDesc(byProduct).map((s) => ({ nome: s.name, qtd: Number(s.n), total: Number(s.total) })),
      },
      {
        title: "Por forma de pagamento",
        file: "faturamento-por-forma-de-pagamento",
        columns: [
          { key: "nome", label: "Forma" },
          { key: "total", label: "Recebido", format: "money" },
          { key: "taxas", label: "Taxas", format: "money" },
        ],
        rows: sortDesc(byMethod).map((m) => ({ nome: m.name, total: Number(m.total), taxas: Number(m.fees) })),
      },
    ],
  };
}

// ---------------------------------------------------------------- Agenda
export async function agendaReport(orgId: string, p: Period, staffId?: string): Promise<Report> {
  const db = await getDb();
  const { start, end } = bounds(p);
  const staffFilter = staffId ? [eq(appointments.staffMemberId, staffId)] : [];
  const inPeriod = and(eq(appointments.organizationId, orgId), gte(appointments.startsAt, start), lt(appointments.startsAt, end), ...staffFilter);
  const [barbers, byStatus, heat, sources, [lead]] = await Promise.all([
    db
      .select({ id: staffMembers.id, name: staffMembers.fullName })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isBarber, true), isNull(staffMembers.deletedAt), ...(staffId ? [eq(staffMembers.id, staffId)] : [])))
      .orderBy(asc(staffMembers.sortOrder)),
    db
      .select({ staffId: appointments.staffMemberId, status: appointments.status, n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(inPeriod)
      .groupBy(appointments.staffMemberId, appointments.status),
    db
      .select({
        wd: sql<number>`extract(dow from ${appointments.startsAt} at time zone ${TZ})::int`,
        hour: sql<number>`extract(hour from ${appointments.startsAt} at time zone ${TZ})::int`,
        n: sql<number>`count(*)::int`,
      })
      .from(appointments)
      .where(and(inPeriod, inArray(appointments.status, ["completed", "scheduled", "confirmed", "arrived", "in_progress"])))
      .groupBy(sql`1`, sql`2`),
    db.select({ source: appointments.source, n: sql<number>`count(*)::int` }).from(appointments).where(inPeriod).groupBy(appointments.source),
    db
      .select({ hours: sql<number | null>`avg(extract(epoch from (${appointments.startsAt} - ${appointments.createdAt})) / 3600)::float` })
      .from(appointments)
      .where(and(inPeriod, ne(appointments.source, "walk_in"))),
  ]);
  const days = daysIn(p);
  const occ = await Promise.all(barbers.map((b) => occupancy(orgId, p.from, days, b.id)));
  const count = (sid: string | null, statuses: string[]) =>
    byStatus.filter((r) => (sid === null || r.staffId === sid) && statuses.includes(r.status)).reduce((a, r) => a + Number(r.n), 0);
  const past = ["completed", "no_show"];
  const total = count(null, ["scheduled", "confirmed", "arrived", "in_progress", "completed", "no_show", "cancelled"]);
  const noShowRate = pct(count(null, ["no_show"]), count(null, past));
  const cancelRate = pct(count(null, ["cancelled"]), total);
  const sumOcc = occ.reduce((a, o) => ({ available: a.available + o.available, booked: a.booked + o.booked }), { available: 0, booked: 0 });
  const sourceLabels: Record<string, string> = { online: "Online", internal: "Pela equipe", walk_in: "Encaixe/fila", portal: "Portal do cliente" };
  const leadHours = lead?.hours ? Number(lead.hours) : null;

  return {
    kpis: [
      { label: "Agendamentos", value: String(total) },
      { label: "Ocupação", value: fmtPct(pct(sumOcc.booked, sumOcc.available)) },
      { label: "Taxa de faltas", value: fmtPct(noShowRate) },
      { label: "Taxa de cancelamento", value: fmtPct(cancelRate) },
      { label: "Antecedência média", value: leadHours === null ? "—" : leadHours >= 48 ? `${(leadHours / 24).toFixed(1).replace(".", ",")} dias` : `${Math.round(leadHours)} h` },
    ],
    charts: [
      { type: "heatmap", title: "Movimento por dia e horário", cells: heat.map((h) => ({ wd: Number(h.wd), hour: Number(h.hour), n: Number(h.n) })), wide: true },
      { type: "donut", title: "Origem dos agendamentos", data: sources.map((s) => ({ label: sourceLabels[s.source] ?? s.source, value: Number(s.n) })), money: false },
      {
        type: "bars",
        title: "Ocupação por barbeiro (%)",
        data: barbers.map((b, i) => ({ nome: b.name.split(" ")[0], Ocupação: Math.round((pct(occ[i].booked, occ[i].available) ?? 0) * 100) })),
        xKey: "nome",
        series: [{ key: "Ocupação", label: "Ocupação (%)" }],
      },
    ],
    tables: [
      {
        title: "Por barbeiro",
        file: "agenda-por-barbeiro",
        columns: [
          { key: "nome", label: "Barbeiro" },
          { key: "agendados", label: "Agendamentos", format: "int" },
          { key: "concluidos", label: "Concluídos", format: "int" },
          { key: "faltas", label: "Faltas", format: "int" },
          { key: "cancelados", label: "Cancelados", format: "int" },
          { key: "ocupacao", label: "Ocupação", format: "percent" },
        ],
        rows: barbers.map((b, i) => ({
          nome: b.name,
          agendados: count(b.id, ["scheduled", "confirmed", "arrived", "in_progress", "completed", "no_show", "cancelled"]),
          concluidos: count(b.id, ["completed"]),
          faltas: count(b.id, ["no_show"]),
          cancelados: count(b.id, ["cancelled"]),
          ocupacao: pct(occ[i].booked, occ[i].available),
        })),
      },
    ],
  };
}

// ---------------------------------------------------------------- Clientes
export async function clientsReport(orgId: string, p: Period): Promise<Report> {
  const db = await getDb();
  const { start, end } = bounds(p);
  const [visits, first, top, sources, [avgReturn], returnBase] = await Promise.all([
    db
      .select({ clientId: appointments.clientId })
      .from(appointments)
      .where(and(eq(appointments.organizationId, orgId), eq(appointments.status, "completed"), gte(appointments.startsAt, start), lt(appointments.startsAt, end)))
      .groupBy(appointments.clientId),
    db
      .select({ clientId: appointments.clientId, first: sql<Date>`min(${appointments.startsAt})`.mapWith((v) => new Date(v)) })
      .from(appointments)
      .where(and(eq(appointments.organizationId, orgId), eq(appointments.status, "completed"), lt(appointments.startsAt, end)))
      .groupBy(appointments.clientId),
    db
      .select({ id: clients.id, name: clients.fullName, total: sql<number>`sum(${orders.totalCents} - ${orders.tipCents})::int`, n: sql<number>`count(*)::int` })
      .from(orders)
      .innerJoin(clients, eq(clients.id, orders.clientId))
      .where(and(eq(orders.organizationId, orgId), eq(orders.status, "closed"), gte(orders.closedAt, start), lt(orders.closedAt, end), sql`${clients.phoneWhatsapp} not like 'avulso-%'`))
      .groupBy(clients.id, clients.fullName)
      .orderBy(sql`3 desc`)
      .limit(20),
    db
      .select({ source: clients.source, n: sql<number>`count(*)::int` })
      .from(clients)
      .where(and(eq(clients.organizationId, orgId), isNull(clients.deletedAt), gte(clients.createdAt, start), lt(clients.createdAt, end)))
      .groupBy(clients.source),
    db
      .select({ avg: sql<number | null>`avg(${clients.avgReturnDays})::float` })
      .from(clients)
      .where(and(eq(clients.organizationId, orgId), isNull(clients.deletedAt))),
    // Retorno em até 45 dias: visitas do período que já tiveram 45 dias para "voltar".
    db
      .select({
        eligible: sql<number>`count(*)::int`,
        returned: sql<number>`count(*) filter (where exists (select 1 from ${appointments} b where b.client_id = "appointments"."client_id" and b.status = 'completed' and b.starts_at > "appointments"."starts_at" and b.starts_at <= "appointments"."starts_at" + interval '45 days'))::int`,
      })
      .from(appointments)
      .where(
        and(
          eq(appointments.organizationId, orgId),
          eq(appointments.status, "completed"),
          gte(appointments.startsAt, start),
          lt(appointments.startsAt, end),
          sql`${appointments.startsAt} <= now() - interval '45 days'`,
        ),
      ),
  ]);
  const firstMap = new Map(first.map((f) => [f.clientId, new Date(f.first)]));
  const isNew = visits.filter((v) => (firstMap.get(v.clientId)?.getTime() ?? 0) >= start.getTime()).length;
  const returning = visits.length - isNew;
  const rb = returnBase[0];
  const returnRate = pct(Number(rb?.returned ?? 0), Number(rb?.eligible ?? 0));
  return {
    kpis: [
      { label: "Clientes atendidos", value: String(visits.length) },
      { label: "Novos", value: String(isNew), hint: "primeira visita no período" },
      { label: "Taxa de retorno (45 dias)", value: fmtPct(returnRate), hint: rb && Number(rb.eligible) ? undefined : "precisa de 45 dias de histórico" },
      { label: "Intervalo médio de retorno", value: avgReturn?.avg ? `${Math.round(Number(avgReturn.avg))} dias` : "—" },
    ],
    charts: [
      { type: "donut", title: "Novos × recorrentes", data: [{ label: "Novos", value: isNew }, { label: "Recorrentes", value: returning }], money: false },
      {
        type: "donut",
        title: "Como os novos clientes chegaram",
        data: sources.map((s) => ({ label: s.source ? (clientSourceLabels[s.source] ?? s.source) : "Não informado", value: Number(s.n) })),
        money: false,
      },
    ],
    tables: [
      {
        title: "Clientes que mais gastaram",
        file: "clientes-que-mais-gastaram",
        columns: [
          { key: "nome", label: "Cliente" },
          { key: "visitas", label: "Comandas", format: "int" },
          { key: "total", label: "Gasto", format: "money" },
        ],
        rows: top.map((t) => ({ nome: t.name, visitas: Number(t.n), total: Number(t.total) })),
      },
    ],
  };
}

// ---------------------------------------------------------------- Equipe
export async function teamReport(orgId: string, p: Period, staffId?: string): Promise<Report> {
  const db = await getDb();
  const { start, end } = bounds(p);
  const only = staffId ? [eq(staffMembers.id, staffId)] : [];
  const [barbers, revenue, done, comm, rating, history] = await Promise.all([
    db
      .select({ id: staffMembers.id, name: staffMembers.fullName })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isBarber, true), isNull(staffMembers.deletedAt), ...only))
      .orderBy(asc(staffMembers.sortOrder)),
    db
      .select({ staffId: orderItems.staffMemberId, total: sql<number>`sum(${orderItems.totalCents})::int`, n: sql<number>`count(distinct ${orders.id})::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(eq(orders.organizationId, orgId), eq(orders.status, "closed"), gte(orders.closedAt, start), lt(orders.closedAt, end)))
      .groupBy(orderItems.staffMemberId),
    db
      .select({ staffId: appointments.staffMemberId, n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(and(eq(appointments.organizationId, orgId), eq(appointments.status, "completed"), gte(appointments.startsAt, start), lt(appointments.startsAt, end)))
      .groupBy(appointments.staffMemberId),
    db
      .select({ staffId: commissionEntries.staffMemberId, total: sql<number>`sum(${commissionEntries.amountCents})::int` })
      .from(commissionEntries)
      .where(and(eq(commissionEntries.organizationId, orgId), ne(commissionEntries.status, "reversed"), gte(commissionEntries.occurredAt, start), lt(commissionEntries.occurredAt, end)))
      .groupBy(commissionEntries.staffMemberId),
    db
      .select({ staffId: reviews.staffMemberId, avg: sql<number>`avg(${reviews.rating})::float`, n: sql<number>`count(*)::int` })
      .from(reviews)
      .where(and(eq(reviews.organizationId, orgId), gte(reviews.createdAt, start), lt(reviews.createdAt, end)))
      .groupBy(reviews.staffMemberId),
    // Fidelização: das visitas do período, quantas foram com o mesmo barbeiro da visita anterior.
    db
      .select({ clientId: appointments.clientId, staffId: appointments.staffMemberId, at: appointments.startsAt })
      .from(appointments)
      .where(and(eq(appointments.organizationId, orgId), eq(appointments.status, "completed"), gte(appointments.startsAt, new Date(start.getTime() - 120 * 86_400_000)), lt(appointments.startsAt, end)))
      .orderBy(asc(appointments.clientId), asc(appointments.startsAt)),
  ]);
  const loyal = new Map<string, { same: number; total: number }>();
  for (let i = 1; i < history.length; i++) {
    const prev = history[i - 1];
    const cur = history[i];
    if (prev.clientId !== cur.clientId || cur.at < start) continue;
    const l = loyal.get(prev.staffId) ?? { same: 0, total: 0 };
    l.total++;
    if (prev.staffId === cur.staffId) l.same++;
    loyal.set(prev.staffId, l);
  }
  const rows = barbers.map((b) => {
    const r = revenue.find((x) => x.staffId === b.id);
    const total = Number(r?.total ?? 0);
    const n = Number(r?.n ?? 0);
    const rt = rating.find((x) => x.staffId === b.id);
    const l = loyal.get(b.id);
    return {
      nome: b.name,
      atendimentos: Number(done.find((x) => x.staffId === b.id)?.n ?? 0),
      faturamento: total,
      ticket: n ? Math.round(total / n) : 0,
      comissao: Number(comm.find((x) => x.staffId === b.id)?.total ?? 0),
      nota: rt ? Number(rt.avg) : null,
      fidelizacao: l ? pct(l.same, l.total) : null,
    };
  });
  return {
    kpis: staffId
      ? [
          { label: "Atendimentos", value: String(rows[0]?.atendimentos ?? 0) },
          { label: "Faturamento", value: formatCurrency(rows[0]?.faturamento ?? 0) },
          { label: "Comissão", value: formatCurrency(rows[0]?.comissao ?? 0) },
          { label: "Fidelização", value: fmtPct(rows[0]?.fidelizacao ?? null), hint: "clientes que voltaram com você" },
        ]
      : [],
    charts: [
      {
        type: "bars",
        title: "Faturamento por barbeiro",
        data: rows.map((r) => ({ nome: r.nome.split(" ")[0], Faturamento: r.faturamento, Comissão: r.comissao })),
        xKey: "nome",
        series: [
          { key: "Faturamento", label: "Faturamento" },
          { key: "Comissão", label: "Comissão" },
        ],
        money: true,
        wide: true,
      },
    ],
    tables: [
      {
        title: "Desempenho da equipe",
        file: "equipe",
        columns: [
          { key: "nome", label: "Barbeiro" },
          { key: "atendimentos", label: "Atendimentos", format: "int" },
          { key: "faturamento", label: "Faturamento", format: "money" },
          { key: "ticket", label: "Ticket médio", format: "money" },
          { key: "comissao", label: "Comissão", format: "money" },
          { key: "nota", label: "Nota média", format: "rating" },
          { key: "fidelizacao", label: "Fidelização", format: "percent" },
        ],
        rows,
      },
    ],
    note: "Fidelização: das visitas no período, quantas foram com o mesmo barbeiro da visita anterior do cliente.",
  };
}

// ---------------------------------------------------------------- Produtos
export async function productsReport(orgId: string, p: Period): Promise<Report> {
  const db = await getDb();
  const { start, end } = bounds(p);
  const [sold, stock, losses] = await Promise.all([
    db
      .select({
        name: products.name,
        qty: sql<number>`sum(${orderItems.quantity})::int`,
        total: sql<number>`sum(${orderItems.totalCents})::int`,
        cost: sql<number>`sum(${orderItems.quantity} * ${products.costCents})::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .where(and(eq(orders.organizationId, orgId), eq(orders.status, "closed"), gte(orders.closedAt, start), lt(orders.closedAt, end)))
      .groupBy(products.name)
      .orderBy(sql`2 desc`),
    db
      .select({
        name: products.name,
        cost: products.costCents,
        price: products.priceCents,
        stock: sql<number>`coalesce((select sum(m.quantity) from ${stockMovements} m where m.product_id = "products"."id"), 0)::int`,
      })
      .from(products)
      .where(and(eq(products.organizationId, orgId), isNull(products.deletedAt))),
    db
      .select({ name: products.name, type: stockMovements.type, qty: sql<number>`sum(-${stockMovements.quantity})::int`, cost: sql<number>`sum(-${stockMovements.quantity} * ${products.costCents})::int` })
      .from(stockMovements)
      .innerJoin(products, eq(products.id, stockMovements.productId))
      .where(and(eq(stockMovements.organizationId, orgId), inArray(stockMovements.type, ["loss", "internal_use"]), gte(stockMovements.createdAt, start), lt(stockMovements.createdAt, end)))
      .groupBy(products.name, stockMovements.type),
  ]);
  const revenue = sold.reduce((a, s) => a + Number(s.total), 0);
  const cost = sold.reduce((a, s) => a + Number(s.cost), 0);
  const stockValue = stock.reduce((a, s) => a + Math.max(0, Number(s.stock)) * s.cost, 0);
  const lossValue = losses.reduce((a, l) => a + Number(l.cost), 0);
  return {
    kpis: [
      { label: "Vendas de produtos", value: formatCurrency(revenue) },
      { label: "Margem", value: formatCurrency(revenue - cost), hint: revenue ? `${Math.round(((revenue - cost) / revenue) * 100)}% sobre a venda` : undefined },
      { label: "Valor em estoque (custo)", value: formatCurrency(stockValue) },
      { label: "Perdas e uso interno", value: formatCurrency(lossValue) },
    ],
    charts: [
      {
        type: "bars",
        title: "Mais vendidos (quantidade)",
        data: sold.slice(0, 10).map((s) => ({ nome: s.name.length > 18 ? `${s.name.slice(0, 17)}…` : s.name, Quantidade: Number(s.qty) })),
        xKey: "nome",
        series: [{ key: "Quantidade", label: "Quantidade" }],
        wide: true,
      },
    ],
    tables: [
      {
        title: "Vendas por produto",
        file: "produtos-vendas",
        columns: [
          { key: "nome", label: "Produto" },
          { key: "qtd", label: "Quantidade", format: "int" },
          { key: "total", label: "Venda", format: "money" },
          { key: "custo", label: "Custo", format: "money" },
          { key: "margem", label: "Margem", format: "money" },
        ],
        rows: sold.map((s) => ({ nome: s.name, qtd: Number(s.qty), total: Number(s.total), custo: Number(s.cost), margem: Number(s.total) - Number(s.cost) })),
      },
      {
        title: "Perdas e uso interno",
        file: "produtos-perdas",
        columns: [
          { key: "nome", label: "Produto" },
          { key: "tipo", label: "Tipo" },
          { key: "qtd", label: "Quantidade", format: "int" },
          { key: "custo", label: "Custo", format: "money" },
        ],
        rows: losses.map((l) => ({ nome: l.name, tipo: l.type === "loss" ? "Perda" : "Uso interno", qtd: Number(l.qty), custo: Number(l.cost) })),
      },
    ],
  };
}

// ---------------------------------------------------------------- Clube
export async function clubReport(orgId: string, p: Period): Promise<Report> {
  const db = await getDb();
  const { start, end } = bounds(p);
  const [plans, subs, paid, usage, [startActive]] = await Promise.all([
    db.select({ id: subscriptionPlans.id, name: subscriptionPlans.name }).from(subscriptionPlans).where(eq(subscriptionPlans.organizationId, orgId)),
    db
      .select({ planId: clientSubscriptions.planId, status: clientSubscriptions.status, price: clientSubscriptions.priceCents, cancelledAt: clientSubscriptions.cancelledAt, startedAt: clientSubscriptions.startedAt })
      .from(clientSubscriptions)
      .where(eq(clientSubscriptions.organizationId, orgId)),
    db
      .select({ total: sql<number>`coalesce(sum(${subscriptionCharges.amountCents}), 0)::int` })
      .from(subscriptionCharges)
      .where(and(eq(subscriptionCharges.organizationId, orgId), eq(subscriptionCharges.status, "paid"), gte(subscriptionCharges.paidAt, start), lt(subscriptionCharges.paidAt, end))),
    db
      .select({ planId: clientSubscriptions.planId, service: services.name, n: sql<number>`count(*)::int` })
      .from(subscriptionUsages)
      .innerJoin(clientSubscriptions, eq(clientSubscriptions.id, subscriptionUsages.clientSubscriptionId))
      .innerJoin(services, eq(services.id, subscriptionUsages.serviceId))
      .where(and(eq(subscriptionUsages.organizationId, orgId), gte(subscriptionUsages.usedAt, start), lt(subscriptionUsages.usedAt, end)))
      .groupBy(clientSubscriptions.planId, services.name),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(clientSubscriptions)
      .where(
        and(
          eq(clientSubscriptions.organizationId, orgId),
          sql`${clientSubscriptions.startedAt} < ${p.from}`,
          sql`(${clientSubscriptions.cancelledAt} is null or ${clientSubscriptions.cancelledAt} >= ${start})`,
        ),
      ),
  ]);
  const active = subs.filter((s) => s.status === "active" || s.status === "past_due");
  const mrr = active.reduce((a, s) => a + s.price, 0);
  const cancelledIn = subs.filter((s) => s.cancelledAt && s.cancelledAt >= start && s.cancelledAt < end).length;
  const churn = pct(cancelledIn, Number(startActive?.n ?? 0));
  const statusLabels: Record<string, string> = { active: "Ativas", past_due: "Pendentes", suspended: "Suspensas", paused: "Pausadas", cancelled: "Canceladas" };
  return {
    kpis: [
      { label: "Receita recorrente (MRR)", value: formatCurrency(mrr) },
      { label: "Assinantes ativos", value: String(active.length) },
      { label: "Recebido no período", value: formatCurrency(Number(paid[0]?.total ?? 0)) },
      { label: "Cancelamentos (churn)", value: fmtPct(churn), hint: `${cancelledIn} no período` },
    ],
    charts: [
      {
        type: "donut",
        title: "Assinaturas por situação",
        data: Object.entries(statusLabels)
          .map(([k, label]) => ({ label, value: subs.filter((s) => s.status === k).length }))
          .filter((d) => d.value > 0),
        money: false,
      },
      {
        type: "bars",
        title: "Usos no período por plano",
        data: plans.map((pl) => ({ plano: pl.name, Usos: usage.filter((u) => u.planId === pl.id).reduce((a, u) => a + Number(u.n), 0) })),
        xKey: "plano",
        series: [{ key: "Usos", label: "Usos" }],
      },
    ],
    tables: [
      {
        title: "Por plano",
        file: "clube-por-plano",
        columns: [
          { key: "plano", label: "Plano" },
          { key: "ativos", label: "Assinantes ativos", format: "int" },
          { key: "mrr", label: "MRR", format: "money" },
          { key: "usos", label: "Usos no período", format: "int" },
          { key: "cancelados", label: "Cancelados no período", format: "int" },
        ],
        rows: plans.map((pl) => ({
          plano: pl.name,
          ativos: active.filter((s) => s.planId === pl.id).length,
          mrr: active.filter((s) => s.planId === pl.id).reduce((a, s) => a + s.price, 0),
          usos: usage.filter((u) => u.planId === pl.id).reduce((a, u) => a + Number(u.n), 0),
          cancelados: subs.filter((s) => s.planId === pl.id && s.cancelledAt && s.cancelledAt >= start && s.cancelledAt < end).length,
        })),
      },
      {
        title: "Usos por serviço",
        file: "clube-usos-por-servico",
        columns: [
          { key: "plano", label: "Plano" },
          { key: "servico", label: "Serviço" },
          { key: "usos", label: "Usos", format: "int" },
        ],
        rows: usage.map((u) => ({ plano: plans.find((pl) => pl.id === u.planId)?.name ?? "—", servico: u.service, usos: Number(u.n) })),
      },
    ],
  };
}
