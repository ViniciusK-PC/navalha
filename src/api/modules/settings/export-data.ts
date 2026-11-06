import { asc, eq } from "drizzle-orm";
import { strToU8, zipSync } from "fflate";
import { audit } from "@/api/lib/audit";
import type { AppContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import {
  appointments,
  clients,
  clientSubscriptions,
  commissionEntries,
  expenses,
  orderItems,
  orderPayments,
  orders,
  paymentMethods,
  products,
  reviews,
  services,
  staffMembers,
  subscriptionCharges,
  subscriptionPlans,
} from "@/api/db/schema";
import { formatDateTime } from "@/shared/format";

type Cell = string | number | boolean | Date | null | undefined | string[];

function cell(v: Cell): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return formatDateTime(v);
  if (Array.isArray(v)) v = v.join(", ");
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  const s = String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const money = (cents: number | null | undefined) => (cents === null || cents === undefined ? "" : (cents / 100).toFixed(2).replace(".", ","));
const isoDate = (d: string | null | undefined) => (d ? d.split("-").reverse().join("/") : "");

function csv<T>(headers: string[], rows: T[], map: (r: T) => Cell[]): Uint8Array {
  return strToU8(`﻿${[headers.join(";"), ...rows.map((r) => map(r).map(cell).join(";"))].join("\r\n")}`);
}

/** Exporta todos os dados da barbearia (planilhas CSV dentro de um ZIP). Somente administração. */
export async function exportOrganizationZip(ctx: AppContext): Promise<Response> {
  const orgId = ctx.organization.id;
  const db = await getDb();
  const [cl, st, sv, pr, ap, od, it, pa, pm, ex, pl, sb, ch, cm, rv] = await Promise.all([
    db.select().from(clients).where(eq(clients.organizationId, orgId)).orderBy(asc(clients.fullName)),
    db.select().from(staffMembers).where(eq(staffMembers.organizationId, orgId)),
    db.select().from(services).where(eq(services.organizationId, orgId)),
    db.select().from(products).where(eq(products.organizationId, orgId)),
    db.select().from(appointments).where(eq(appointments.organizationId, orgId)).orderBy(asc(appointments.startsAt)),
    db.select().from(orders).where(eq(orders.organizationId, orgId)).orderBy(asc(orders.number)),
    db.select().from(orderItems).where(eq(orderItems.organizationId, orgId)),
    db.select().from(orderPayments).where(eq(orderPayments.organizationId, orgId)),
    db.select().from(paymentMethods).where(eq(paymentMethods.organizationId, orgId)),
    db.select().from(expenses).where(eq(expenses.organizationId, orgId)).orderBy(asc(expenses.dueDate)),
    db.select().from(subscriptionPlans).where(eq(subscriptionPlans.organizationId, orgId)),
    db.select().from(clientSubscriptions).where(eq(clientSubscriptions.organizationId, orgId)),
    db.select().from(subscriptionCharges).where(eq(subscriptionCharges.organizationId, orgId)),
    db.select().from(commissionEntries).where(eq(commissionEntries.organizationId, orgId)).orderBy(asc(commissionEntries.occurredAt)),
    db.select().from(reviews).where(eq(reviews.organizationId, orgId)),
  ]);
  const name = new Map<string, string>([...cl.map((c) => [c.id, c.fullName] as const), ...st.map((s) => [s.id, s.fullName] as const)]);
  const method = new Map(pm.map((m) => [m.id, m.label]));
  const plan = new Map(pl.map((p) => [p.id, p.name]));
  const orderNumber = new Map(od.map((o) => [o.id, o.number]));
  const statusAppt: Record<string, string> = { scheduled: "Agendado", confirmed: "Confirmado", arrived: "Chegou", in_progress: "Em atendimento", completed: "Concluído", no_show: "Faltou", cancelled: "Cancelado" };
  const statusOrder: Record<string, string> = { open: "Aberta", closed: "Fechada", cancelled: "Cancelada" };
  const statusGeneric: Record<string, string> = { pending: "Pendente", paid: "Pago", cancelled: "Cancelado", reversed: "Estornado", active: "Ativa", past_due: "Pendente", suspended: "Suspensa", paused: "Pausada" };

  const files: Record<string, Uint8Array> = {
    "clientes.csv": csv(["Nome", "WhatsApp", "E-mail", "Nascimento", "Visitas", "Total gasto (R$)", "Última visita", "Faltas", "Etiquetas", "Aceita marketing", "Cadastro", "Excluído em"], cl, (c) => [
      c.fullName, c.phoneWhatsapp, c.email, isoDate(c.birthDate), c.visitsCount, money(c.totalSpentCents), c.lastVisitAt, c.noShowCount, c.tags, !!c.marketingConsentAt, c.createdAt, c.deletedAt,
    ]),
    "equipe.csv": csv(["Nome", "Apelido", "Função", "Telefone", "E-mail", "Comissão serviços (%)", "Comissão produtos (%)", "Ativo"], st, (s) => [
      s.fullName, s.nickname, s.roleTitle, s.phone, s.email, s.commissionServicePercent, s.commissionProductPercent, s.isActive && !s.deletedAt,
    ]),
    "servicos.csv": csv(["Serviço", "Duração (min)", "Preço (R$)", "Ativo"], sv, (s) => [s.name, s.durationMin, money(s.priceCents), s.isActive && !s.deletedAt]),
    "produtos.csv": csv(["Produto", "Custo (R$)", "Preço (R$)", "Estoque mínimo", "Ativo"], pr, (p) => [p.name, money(p.costCents), money(p.priceCents), p.minStock, p.isActive && !p.deletedAt]),
    "agendamentos.csv": csv(["Início", "Fim", "Cliente", "Profissional", "Situação", "Origem", "Motivo do cancelamento"], ap, (a) => [
      a.startsAt, a.endsAt, name.get(a.clientId), name.get(a.staffMemberId), statusAppt[a.status], a.source, a.cancelReason,
    ]),
    "comandas.csv": csv(["Número", "Cliente", "Situação", "Subtotal (R$)", "Desconto (R$)", "Gorjeta (R$)", "Total (R$)", "Aberta em", "Fechada em"], od, (o) => [
      o.number, o.clientId ? name.get(o.clientId) : "Avulso", statusOrder[o.status], money(o.subtotalCents), money(o.discountCents), money(o.tipCents), money(o.totalCents), o.createdAt, o.closedAt,
    ]),
    "itens_das_comandas.csv": csv(["Comanda", "Tipo", "Descrição", "Profissional", "Qtd.", "Preço (R$)", "Total (R$)", "Coberto pelo clube", "Comissão (R$)"], it, (i) => [
      orderNumber.get(i.orderId), i.itemType === "service" ? "Serviço" : "Produto", i.description, i.staffMemberId ? name.get(i.staffMemberId) : "", i.quantity, money(i.unitPriceCents), money(i.totalCents), i.coveredBySubscription, money(i.commissionCents),
    ]),
    "pagamentos.csv": csv(["Comanda", "Forma", "Valor (R$)", "Taxa (R$)", "Parcelas", "Data"], pa, (p) => [orderNumber.get(p.orderId), method.get(p.paymentMethodId), money(p.amountCents), money(p.feeCents), p.installments, p.createdAt]),
    "despesas.csv": csv(["Vencimento", "Categoria", "Descrição", "Fornecedor", "Valor (R$)", "Situação", "Pago em", "Recorrente"], ex, (e) => [
      isoDate(e.dueDate), e.category, e.description, e.supplier, money(e.amountCents), statusGeneric[e.status], e.paidAt, e.isRecurring,
    ]),
    "clube_assinaturas.csv": csv(["Cliente", "Plano", "Situação", "Mensalidade (R$)", "Início", "Ciclo atual até", "Cancelada em"], sb, (s) => [
      name.get(s.clientId), plan.get(s.planId), statusGeneric[s.status] ?? s.status, money(s.priceCents), isoDate(s.startedAt), isoDate(s.currentPeriodEnd), s.cancelledAt,
    ]),
    "clube_cobrancas.csv": csv(["Assinatura (cliente)", "Ciclo", "Vencimento", "Valor (R$)", "Situação", "Pago em"], ch, (c) => [
      name.get(sb.find((s) => s.id === c.clientSubscriptionId)?.clientId ?? ""), `${isoDate(c.periodStart)} a ${isoDate(c.periodEnd)}`, isoDate(c.dueDate), money(c.amountCents), statusGeneric[c.status], c.paidAt,
    ]),
    "comissoes.csv": csv(["Data", "Profissional", "Tipo", "Base (R$)", "%", "Comissão (R$)", "Situação"], cm, (c) => [
      c.occurredAt, name.get(c.staffMemberId), { service: "Serviço", product: "Produto", subscription: "Clube", tip: "Gorjeta" }[c.type], money(c.baseCents), c.percent, money(c.amountCents), statusGeneric[c.status],
    ]),
    "avaliacoes.csv": csv(["Data", "Cliente", "Profissional", "Nota", "Comentário", "Etiquetas", "Pública", "Tratativa"], rv, (r) => [
      r.createdAt, r.clientId ? name.get(r.clientId) : "", r.staffMemberId ? name.get(r.staffMemberId) : "", r.rating, r.comment, r.tags, r.isPublic, r.internalNote,
    ]),
    "LEIA-ME.txt": strToU8(
      `Exportação de dados — ${ctx.organization.name}\r\nGerada em ${formatDateTime(new Date())}.\r\n\r\nAs planilhas usam ponto e vírgula (;) como separador e abrem direto no Excel ou no Google Planilhas.\r\nValores em reais com vírgula decimal.\r\n`,
    ),
  };
  const zip = zipSync(files, { level: 6 });
  await audit(db, { organizationId: orgId, actorId: ctx.user.id, entityType: "organization", action: "data_exported", metadata: { files: Object.keys(files).length } });
  return new Response(new Blob([zip as BlobPart], { type: "application/zip" }), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="navalha-${ctx.organization.slug}-${new Date().toISOString().slice(0, 10)}.zip"`,
    },
  });
}
