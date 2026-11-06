import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Tx } from "@/api/db";
import {
  appointments,
  appointmentServices,
  cashSessions,
  clientPreferences,
  clients,
  clientSubscriptions,
  commissionEntries,
  commissionPayouts,
  expenses,
  loyaltyCards,
  loyaltyTransactions,
  messageLogs,
  messageTemplates,
  notifications,
  openingHours,
  orderItems,
  orderPayments,
  orders,
  organizations,
  organizationSettings,
  paymentMethods,
  products,
  reviews,
  serviceCategories,
  services,
  staffAdvances,
  staffMembers,
  staffServices,
  staffTimeOff,
  staffWorkingHours,
  stockMovements,
  subscriptionCharges,
  subscriptionPlans,
  subscriptionPlanServices,
  subscriptionRequests,
  subscriptionUsages,
  waitlistEntries,
  walkInQueue,
} from "@/api/db/schema";
import { addDaysISO, addMonthsISO, periodEndFor } from "@/api/modules/club/periods";
import { syncSubscription } from "@/api/modules/club/server";
import { buildSearchText } from "@/api/modules/clients/search-text";
import { refreshClientStats } from "@/api/modules/orders/server";
import { SUGGESTED_SERVICES } from "@/shared/organization-defaults";
import { todayISO, zonedDateTime } from "@/shared/time";

// ---------- utilidades ----------
const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
const chance = (p: number) => Math.random() < p;
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
function weighted<T>(items: { item: T; w: number }[]): T {
  const total = items.reduce((a, i) => a + i.w, 0);
  let r = Math.random() * total;
  for (const i of items) if ((r -= i.w) <= 0) return i.item;
  return items[items.length - 1].item;
}
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const at = (date: string, min: number) => zonedDateTime(date, hhmm(Math.min(min, 23 * 60 + 59)));
const weekdayOf = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

async function insertMany(tx: Tx, table: PgTable, rows: Record<string, unknown>[], size = 250) {
  for (let i = 0; i < rows.length; i += size) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await tx.insert(table).values(rows.slice(i, i + size) as any);
  }
}

// ---------- conteúdo ----------
const MEN = [
  "Carlos", "Rafael", "Lucas", "Gabriel", "Bruno", "Thiago", "Felipe", "Gustavo", "João Pedro", "Vinícius", "Leonardo", "Henrique",
  "Arthur", "Enzo", "Paulo Henrique", "Mateus", "Pedro", "Rodrigo", "André", "Marcelo", "Eduardo", "Fernando", "Ricardo", "Daniel",
  "Igor", "Caio", "Samuel", "Murilo", "Otávio", "Renato", "Alexandre", "Fábio", "Márcio", "Wesley", "Davi", "Heitor", "Bernardo",
  "Lorenzo", "Nicolas", "Raul", "Jonas", "Sérgio", "Anderson", "Leandro", "Victor", "Luan", "Guilherme", "Yuri", "Matheus", "Júlio",
];
const WOMEN = ["Ana Paula", "Juliana", "Camila", "Fernanda", "Beatriz", "Mariana", "Patrícia", "Aline", "Letícia", "Bianca"];
const KIDS = ["Miguel", "Theo", "Gael", "Benício", "Ravi", "Noah", "Bento", "Joaquim"];
const SURNAMES = [
  "Souza", "Oliveira", "Almeida", "Pereira", "Costa", "Ribeiro", "Martins", "Rocha", "Nunes", "Araújo", "Carvalho", "Barbosa", "Gomes",
  "Fernandes", "Dias", "Silva", "Santos", "Lima", "Rodrigues", "Cardoso", "Teixeira", "Moreira", "Freitas", "Cavalcanti", "Monteiro",
  "Barros", "Correia", "Pinto", "Vieira", "Batista", "Campos", "Moura", "Lopes", "Ramos", "Castro", "Duarte", "Azevedo", "Machado",
];

const EXTRA_SERVICES = [
  { name: "Luzes", category: "Química e coloração", durationMin: 90, priceCents: 12000 },
  { name: "Relaxamento", category: "Química e coloração", durationMin: 40, priceCents: 6000 },
  { name: "Barboterapia com toalha quente", category: "Barba", durationMin: 40, priceCents: 4500 },
];

const SERVICE_WEIGHTS: Record<string, number> = {
  "Corte masculino": 30,
  "Corte degradê/navalhado": 22,
  "Corte + Barba": 20,
  Barba: 12,
  "Pezinho/acabamento": 4,
  Sobrancelha: 3,
  "Pigmentação de barba": 3,
  "Barboterapia com toalha quente": 3,
  Luzes: 1.5,
  Relaxamento: 1.5,
  Hidratação: 1,
  Platinado: 0.5,
};

const PRODUCTS = [
  { name: "Pomada modeladora efeito matte", category: "hair", price: 4500, stock: 14, min: 4, w: 6 },
  { name: "Pomada efeito brilho", category: "hair", price: 4200, stock: 9, min: 4, w: 3 },
  { name: "Cera modeladora", category: "hair", price: 3800, stock: 8, min: 3, w: 3 },
  { name: "Óleo para barba", category: "beard", price: 3900, stock: 2, min: 4, w: 4 },
  { name: "Balm para barba", category: "beard", price: 4200, stock: 7, min: 3, w: 2 },
  { name: "Shampoo para barba", category: "beard", price: 3500, stock: 6, min: 3, w: 2 },
  { name: "Shampoo antiqueda", category: "hair", price: 4900, stock: 5, min: 2, w: 1 },
  { name: "Pós-barba", category: "beard", price: 3200, stock: 8, min: 3, w: 2 },
  { name: "Pente de madeira", category: "accessories", price: 2500, stock: 0, min: 2, w: 1 },
  { name: "Cerveja long neck", category: "drinks", price: 1000, stock: 3, min: 12, w: 12 },
  { name: "Refrigerante lata", category: "drinks", price: 600, stock: 30, min: 12, w: 8 },
  { name: "Água mineral", category: "drinks", price: 400, stock: 40, min: 12, w: 8 },
  { name: "Energético", category: "drinks", price: 1200, stock: 14, min: 6, w: 3 },
  { name: "Café expresso", category: "drinks", price: 500, stock: 60, min: 20, w: 8 },
] as const;

const STAFF = [
  {
    fullName: "Diego Santos",
    nickname: "Diego",
    bio: "Barbeiro master — degradê e navalhado",
    specialties: ["Degradê", "Navalhado"],
    pct: 50,
    color: "#D4A64A",
    hours: { week: [[540, 720], [780, 1140]], sat: [[480, 720], [780, 1020]] },
  },
  {
    fullName: "Matheus Lima",
    nickname: "Matheus",
    bio: "Barba, pigmentação e platinado",
    specialties: ["Barba", "Pigmentação", "Platinado"],
    pct: 45,
    color: "#0F766E",
    hours: { week: [[600, 780], [840, 1200]], sat: [[480, 720], [780, 1080]] },
  },
  {
    fullName: "Kauã Ferreira",
    nickname: "Kauã",
    bio: "Barbeiro júnior",
    specialties: ["Corte masculino", "Infantil"],
    pct: 40,
    color: "#1D4ED8",
    hours: { week: [[540, 780], [840, 1080]], sat: [[480, 720], [780, 960]] },
  },
] as const;

const PREFS_HAIR = {
  sides: ["máquina 0,5", "máquina 1", "máquina 2", "tesoura"],
  fade: ["baixo", "médio", "alto", "navalhado"],
  top: ["tesoura, tirar 2 dedos", "máquina 4", "só aparar as pontas", "texturizado"],
  finish: ["pomada matte", "sem produto", "pomada com brilho", "cera"],
};
const PREFS_BEARD = { style: ["lenhador", "curta e alinhada", "cavanhaque", "desenhada"], outline: ["alinhado", "natural", "marcado na navalha"] };

const GOOD_COMMENTS = [
  "Atendimento nota 10, saí na régua!",
  "Melhor degradê da região.",
  "Ambiente top e pontualidade impecável.",
  "Sempre saio satisfeito, recomendo demais.",
  "Café e cerveja gelada enquanto espera, show!",
  "Profissional muito atencioso, entendeu exatamente o que eu queria.",
  "Barba ficou perfeita com a toalha quente.",
  "Agendamento pelo link é muito prático.",
];
const LOW = [
  { comment: "Esperei mais de 20 minutos além do horário marcado.", tags: ["Pontualidade"], note: "Liguei para o cliente, pedi desculpas e ofereci um desconto na próxima visita." },
  { comment: "O degradê ficou diferente do que eu pedi.", tags: ["Resultado do corte"], note: "Cliente voltou e fizemos o retoque sem custo." },
  { comment: "Achei o atendimento corrido.", tags: ["Atendimento"], note: "Conversamos com a equipe sobre não encaixar horários colados." },
];
const TAGS = ["Pontualidade", "Atendimento", "Resultado do corte", "Ambiente", "Limpeza"];

type Svc = { id: string; name: string; durationMin: number; priceCents: number; commissionPercent: number | null };
type Prod = { id: string; name: string; priceCents: number; costCents: number; finalStock: number; w: number; sold: number };

/** Cria os dados de demonstração dentro da barbearia (tudo marcado com is_demo = true). */
export async function seedDemo(tx: Tx, organizationId: string, userId: string) {
  const today = todayISO();
  const now = new Date();
  const nowMin = toMin(now.toLocaleTimeString("en-GB", { timeZone: "America/Sao_Paulo", hour12: false }).slice(0, 5));
  const [org] = await tx.select().from(organizations).where(eq(organizations.id, organizationId));
  const [settings] = await tx.select().from(organizationSettings).where(eq(organizationSettings.organizationId, organizationId));
  const ddd = org.whatsapp && org.whatsapp.startsWith("55") && org.whatsapp.length >= 12 ? org.whatsapp.slice(2, 4) : "11";

  // ---------- serviços ----------
  const cats = await tx.select().from(serviceCategories).where(eq(serviceCategories.organizationId, organizationId));
  const catId = (name: string) => cats.find((c) => c.name === name)?.id ?? null;
  let svcRows = await tx
    .select()
    .from(services)
    .where(and(eq(services.organizationId, organizationId), eq(services.isActive, true), isNull(services.deletedAt)));
  const newServices: Record<string, unknown>[] = [];
  const toCreate = [...(svcRows.length ? [] : SUGGESTED_SERVICES.filter((s) => s.enabled)), ...EXTRA_SERVICES].filter(
    (s) => !svcRows.some((r) => r.name.toLowerCase() === s.name.toLowerCase()),
  );
  toCreate.forEach((s, i) =>
    newServices.push({
      id: randomUUID(),
      organizationId,
      categoryId: catId(s.category),
      name: s.name,
      durationMin: s.durationMin,
      priceCents: s.priceCents,
      sortOrder: 50 + i,
      isDemo: true,
    }),
  );
  await insertMany(tx, services, newServices);
  svcRows = await tx
    .select()
    .from(services)
    .where(and(eq(services.organizationId, organizationId), eq(services.isActive, true), isNull(services.deletedAt)));
  const svcs: Svc[] = svcRows.map((s) => ({ id: s.id, name: s.name, durationMin: s.durationMin, priceCents: s.priceCents, commissionPercent: s.commissionPercent }));
  const byName = (name: string) => svcs.find((s) => s.name === name);
  const adultSvcs = svcs.filter((s) => s.name !== "Corte infantil");
  const svcWeights = adultSvcs.map((s) => ({ item: s, w: SERVICE_WEIGHTS[s.name] ?? 1 }));

  // ---------- equipe ----------
  const staff = STAFF.map((s, i) => ({ ...s, id: randomUUID(), sortOrder: 50 + i }));
  const larissaId = randomUUID();
  await insertMany(tx, staffMembers, [
    ...staff.map((s) => ({
      id: s.id,
      organizationId,
      fullName: s.fullName,
      nickname: s.nickname,
      roleTitle: "Barbeiro",
      bio: s.bio,
      specialties: [...s.specialties],
      calendarColor: s.color,
      commissionServicePercent: s.pct,
      commissionProductPercent: 10,
      sortOrder: s.sortOrder,
      phone: `55${ddd}9${rand(10000000, 99999999)}`,
      isDemo: true,
    })),
    { id: larissaId, organizationId, fullName: "Larissa Mendes", nickname: "Larissa", roleTitle: "Recepção", isBarber: false, acceptsOnlineBooking: false, sortOrder: 60, isDemo: true },
  ]);
  const hoursRows: Record<string, unknown>[] = [];
  for (const s of staff) {
    for (const wd of [2, 3, 4, 5, 6]) {
      for (const [a, b] of wd === 6 ? s.hours.sat : s.hours.week) hoursRows.push({ organizationId, staffMemberId: s.id, weekday: wd, startTime: hhmm(a), endTime: hhmm(b) });
    }
  }
  for (const wd of [2, 3, 4, 5, 6]) hoursRows.push({ organizationId, staffMemberId: larissaId, weekday: wd, startTime: "09:00", endTime: "18:00" });
  await insertMany(tx, staffWorkingHours, hoursRows);
  await insertMany(
    tx,
    staffServices,
    staff.flatMap((s) =>
      svcs.map((v) => ({
        organizationId,
        staffMemberId: s.id,
        serviceId: v.id,
        priceCents: s.fullName === "Diego Santos" && v.name === "Corte degradê/navalhado" ? v.priceCents + 1000 : null,
      })),
    ),
  );
  const priceFor = (staffId: string, v: Svc) => (staffId === staff[0].id && v.name === "Corte degradê/navalhado" ? v.priceCents + 1000 : v.priceCents);
  // Folga do Kauã na próxima semana (terça a quinta).
  const wdToday = weekdayOf(today);
  const nextTue = addDaysISO(today, ((2 - wdToday + 7) % 7) + 7);
  const offFrom = nextTue;
  const offTo = addDaysISO(nextTue, 2);
  await tx.insert(staffTimeOff).values({
    organizationId,
    staffMemberId: staff[2].id,
    startsAt: zonedDateTime(offFrom, "00:00"),
    endsAt: zonedDateTime(addDaysISO(offTo, 1), "00:00"),
    reason: "vacation",
    note: "Férias",
    createdBy: userId,
  });

  // ---------- produtos (o estoque final é ajustado no fim) ----------
  const prods: Prod[] = PRODUCTS.map((p) => ({ id: randomUUID(), name: p.name, priceCents: p.price, costCents: Math.round(p.price * 0.5), finalStock: p.stock, w: p.w, sold: 0 }));
  await insertMany(
    tx,
    products,
    PRODUCTS.map((p, i) => ({
      id: prods[i].id,
      organizationId,
      name: p.name,
      category: p.category,
      costCents: prods[i].costCents,
      priceCents: p.price,
      minStock: p.min,
      isDemo: true,
    })),
  );

  // ---------- clientes ----------
  type Cl = { id: string; name: string; phone: string; kid: boolean; since: number; until: number; staffId: string; lastDay: number; sub?: SubPlan };
  const usedPhones = new Set<string>();
  const phone = () => {
    let p = "";
    do p = `55${ddd}9${rand(10000000, 99999999)}`;
    while (usedPhones.has(p));
    usedPhones.add(p);
    return p;
  };
  const usedNames = new Set<string>();
  const fullName = (first: readonly string[]) => {
    let n = "";
    do n = `${pick(first)} ${pick(SURNAMES)}`;
    while (usedNames.has(n));
    usedNames.add(n);
    return n;
  };
  const people: Cl[] = [];
  for (let i = 0; i < 147; i++) {
    const kid = i >= 132 && i < 140;
    const woman = i >= 140;
    const name = kid ? fullName(KIDS) : woman ? fullName(WOMEN) : fullName(MEN);
    // 15 sumidos (só aparecem no começo do período), ~25 novos (aparecem depois), o resto frequente.
    const since = i < 25 ? rand(-60, -10) : -90;
    const until = i >= 25 && i < 40 ? -66 : 99;
    people.push({ id: randomUUID(), name, phone: phone(), kid, since, until, staffId: pick(staff).id, lastDay: -999 });
  }
  // 3 duplicados (mesmo nome, outro telefone) para testar "Mesclar".
  for (const src of [people[50], people[70], people[90]]) {
    people.push({ ...src, id: randomUUID(), phone: phone(), since: -30, until: -30, lastDay: -999 });
  }
  const birthdaysSoon = new Set([people[45].id, people[60].id, people[80].id, people[100].id, people[120].id]);
  const sources = ["instagram", "referral", "google", "walk_by", "online_booking", "other"] as const;
  await insertMany(
    tx,
    clients,
    people.map((c, i) => {
      const year = c.kid ? rand(2013, 2019) : rand(1968, 2005);
      const md = birthdaysSoon.has(c.id) ? addDaysISO(today, rand(0, 6)).slice(5) : `${String(rand(1, 12)).padStart(2, "0")}-${String(rand(1, 28)).padStart(2, "0")}`;
      const createdAt = c.since > -90 ? zonedDateTime(addDaysISO(today, c.since), "10:00") : zonedDateTime(addDaysISO(today, -rand(100, 500)), "10:00");
      const blocked = i === 10 || i === 11;
      return {
        id: c.id,
        organizationId,
        fullName: c.name,
        phoneWhatsapp: c.phone,
        birthDate: chance(0.8) || birthdaysSoon.has(c.id) ? `${year}-${md}` : null,
        source: c.since > -90 ? pick(["instagram", "online_booking", "referral"] as const) : pick(sources),
        preferredStaffId: c.staffId,
        tags: c.kid ? ["Infantil"] : [],
        notes: c.kid ? "Vem acompanhado do pai." : null,
        marketingConsentAt: chance(0.85) ? createdAt : null,
        privacyConsentAt: createdAt,
        onlineBookingBlocked: blocked,
        noShowCount: blocked ? 3 : 0,
        searchText: buildSearchText(c.name, c.phone),
        createdAt,
        isDemo: true,
      };
    }),
  );
  await insertMany(
    tx,
    clientPreferences,
    people
      .filter((c) => !c.kid && chance(0.6))
      .map((c) => ({
        clientId: c.id,
        organizationId,
        hair: Object.fromEntries(Object.entries(PREFS_HAIR).map(([k, v]) => [k, pick(v)])),
        beard: chance(0.6) ? Object.fromEntries(Object.entries(PREFS_BEARD).map(([k, v]) => [k, pick(v)])) : {},
        sensitivities: chance(0.08) ? "Pele sensível na nuca" : null,
      })),
  );

  // ---------- clube ----------
  type SubPlan = { planId: string; serviceIds: string[]; subId: string; startedAt: string; cancelledAt?: string };
  const planDefs = [
    { name: "Clube Corte", price: 8990, minDays: 7, services: ["Corte masculino", "Corte degradê/navalhado"], qty: null, desc: "Cortes ilimitados (mínimo de 7 dias entre um e outro)." },
    { name: "Clube Corte + Barba", price: 13990, minDays: 7, services: ["Corte masculino", "Corte degradê/navalhado", "Barba", "Corte + Barba"], qty: null, desc: "Corte e barba ilimitados." },
    { name: "Clube Barba", price: 6990, minDays: 0, services: ["Barba"], qty: 4, desc: "4 barbas por mês." },
  ];
  const plans = planDefs.map((p) => ({ ...p, id: randomUUID(), serviceIds: p.services.map((n) => byName(n)?.id).filter((x): x is string => !!x) }));
  await insertMany(
    tx,
    subscriptionPlans,
    plans.map((p) => ({ id: p.id, organizationId, name: p.name, description: p.desc, priceCents: p.price, minDaysBetweenUses: p.minDays, isDemo: true })),
  );
  await insertMany(
    tx,
    subscriptionPlanServices,
    plans.flatMap((p) => p.serviceIds.map((serviceId) => ({ planId: p.id, serviceId, quantityPerCycle: p.qty }))),
  );
  const subscribers = people.filter((c) => !c.kid && c.since === -90 && c.until === 99).slice(0, 28);
  const subRows: (typeof clientSubscriptions.$inferInsert)[] = [];
  subscribers.forEach((c, i) => {
    const plan = i < 14 ? plans[0] : i < 23 ? plans[1] : plans[2];
    // 3 em atraso (vencidas há 2, 4 e 9 dias) e 1 cancelada.
    const startedAt = i >= 24 && i < 27 ? addMonthsISO(addDaysISO(today, -[2, 4, 9][i - 24]), -2) : addDaysISO(today, -rand(62, 100));
    const subId = randomUUID();
    c.sub = { planId: plan.id, serviceIds: plan.serviceIds, subId, startedAt, cancelledAt: i === 27 ? addDaysISO(today, -20) : undefined };
    subRows.push({
      id: subId,
      organizationId,
      clientId: c.id,
      planId: plan.id,
      status: "active",
      priceCents: plan.price,
      dueDay: Math.min(28, Number(startedAt.slice(8))),
      startedAt,
      currentPeriodStart: startedAt,
      currentPeriodEnd: periodEndFor(startedAt),
      isDemo: true,
    });
  });
  await insertMany(tx, clientSubscriptions, subRows);

  // ---------- agenda (90 dias para trás + 7 para frente) ----------
  const [orgHours, methods, templates] = await Promise.all([
    tx.select().from(openingHours).where(eq(openingHours.organizationId, organizationId)),
    tx.select().from(paymentMethods).where(and(eq(paymentMethods.organizationId, organizationId), eq(paymentMethods.isActive, true))),
    tx.select().from(messageTemplates).where(eq(messageTemplates.organizationId, organizationId)),
  ]);
  const openDays = new Set(orgHours.length ? orgHours.map((h) => h.weekday) : [2, 3, 4, 5, 6]);
  const method = (kind: string) => methods.find((m) => m.kind === kind) ?? methods[0];

  const apptRows: Record<string, unknown>[] = [];
  const apptSvcRows: Record<string, unknown>[] = [];
  const orderRows: Record<string, unknown>[] = [];
  const itemRows: Record<string, unknown>[] = [];
  const payRows: Record<string, unknown>[] = [];
  const commRows: (Record<string, unknown> & { staffMemberId: string; amountCents: number; occurredAt: Date })[] = [];
  const usageRows: Record<string, unknown>[] = [];
  const completed: { id: string; clientId: string; staffId: string; endsAt: Date }[] = [];
  const sessions = new Map<string, { id: string; byMethod: Map<string, number>; cash: number }>();
  let nextNumber = org.nextOrderNumber;
  let inProgressDone = false;
  let arrivedDone = false;

  const sessionFor = (date: string) => {
    let s = sessions.get(date);
    if (!s) {
      s = { id: randomUUID(), byMethod: new Map(), cash: 0 };
      sessions.set(date, s);
    }
    return s;
  };

  const pickClient = (dayIdx: number, staffId: string): Cl | null => {
    for (let t = 0; t < 12; t++) {
      const c = chance(0.55) ? pick(people.filter((p) => p.staffId === staffId)) : pick(people);
      if (dayIdx < c.since || dayIdx > c.until || dayIdx - c.lastDay < 7) continue;
      return c;
    }
    return null;
  };

  const subscriptionCommission = (v: Svc) =>
    settings.subscriptionCommissionMode === "fixed" ? settings.subscriptionCommissionValue : Math.round((v.priceCents * settings.subscriptionCommissionValue) / 100);

  for (let dayIdx = -90; dayIdx <= 7; dayIdx++) {
    const date = addDaysISO(today, dayIdx);
    const wd = weekdayOf(date);
    if (!openDays.has(wd)) continue;
    const busy = wd === 5 || wd === 6 ? 0.52 : wd === 4 ? 0.42 : 0.34;
    for (const s of staff) {
      if (s.id === staff[2].id && date >= offFrom && date <= offTo) continue;
      for (const [from, to] of wd === 6 ? s.hours.sat : s.hours.week) {
        let cursor = from;
        while (cursor + 30 <= to) {
          const isNow = dayIdx === 0 && cursor <= nowMin && nowMin < cursor + 45;
          const forceNow = isNow && !inProgressDone && s === staff[0];
          const p = (dayIdx > 0 ? 0.7 : busy) + (cursor >= 17 * 60 ? 0.15 : 0);
          if (!forceNow && !chance(p)) {
            cursor += 30;
            continue;
          }
          const client = pickClient(dayIdx, s.id);
          if (!client) {
            cursor += 30;
            continue;
          }
          let chosen: Svc[];
          if (client.kid && byName("Corte infantil")) chosen = [byName("Corte infantil")!];
          else {
            const planSvc = client.sub?.serviceIds.length && chance(0.8) ? svcs.find((v) => v.id === pick(client.sub!.serviceIds)) : undefined;
            chosen = [planSvc ?? weighted(svcWeights)];
          }
          if (chance(0.1) && byName("Sobrancelha") && chosen[0].name !== "Sobrancelha") chosen.push(byName("Sobrancelha")!);
          const dur = chosen.reduce((a, v) => a + v.durationMin, 0);
          if (cursor + dur > to) {
            cursor += 30;
            continue;
          }
          const startsAt = at(date, cursor);
          const endsAt = at(date, cursor + dur);
          const id = randomUUID();
          let status: string;
          if (endsAt <= now) {
            const r = Math.random();
            status = r < 0.06 ? "no_show" : r < 0.14 ? "cancelled" : "completed";
          } else if (startsAt <= now) {
            status = inProgressDone ? "confirmed" : "in_progress";
            inProgressDone = true;
          } else if (dayIdx === 0 && !arrivedDone && startsAt.getTime() - now.getTime() < 90 * 60_000) {
            status = "arrived";
            arrivedDone = true;
          } else {
            status = chance(dayIdx <= 1 ? 0.45 : 0.3) ? "confirmed" : "scheduled";
          }
          if (status !== "cancelled") client.lastDay = dayIdx;
          const source = chance(0.35) ? "online" : chance(0.05) ? "walk_in" : "internal";
          apptRows.push({
            id,
            organizationId,
            clientId: client.id,
            staffMemberId: s.id,
            startsAt,
            endsAt,
            status,
            source,
            confirmedAt: status === "confirmed" || status === "completed" ? new Date(startsAt.getTime() - 20 * 3600_000) : null,
            reminderSentAt: status === "completed" && chance(0.6) ? new Date(startsAt.getTime() - 24 * 3600_000) : null,
            cancelReason: status === "cancelled" ? pick(["Imprevisto no trabalho", "Cliente remarcou", "Ficou doente"]) : null,
            cancelledBy: status === "cancelled" ? "client" : null,
            createdBy: source === "online" ? null : userId,
            createdAt: new Date(startsAt.getTime() - rand(1, 6) * 86_400_000),
            isDemo: true,
          });
          chosen.forEach((v, i) => apptSvcRows.push({ appointmentId: id, serviceId: v.id, priceCents: priceFor(s.id, v), durationMin: v.durationMin, sortOrder: i }));
          if (status === "no_show") client.lastDay = dayIdx - 7;

          if (status === "completed") {
            completed.push({ id, clientId: client.id, staffId: s.id, endsAt });
            const orderId = randomUUID();
            const closedAt = new Date(endsAt.getTime() + 3 * 60_000);
            const session = sessionFor(date);
            let subtotal = 0;
            for (const v of chosen) {
              const itemId = randomUUID();
              const sub = client.sub;
              const covered =
                !!sub && sub.serviceIds.includes(v.id) && date >= sub.startedAt && (!sub.cancelledAt || date < sub.cancelledAt);
              const price = priceFor(s.id, v);
              const total = covered ? 0 : price;
              const pct = v.commissionPercent ?? s.pct;
              const commission = covered ? subscriptionCommission(v) : Math.round((total * pct) / 100);
              itemRows.push({
                id: itemId,
                organizationId,
                orderId,
                itemType: "service",
                serviceId: v.id,
                description: v.name,
                staffMemberId: s.id,
                unitPriceCents: price,
                totalCents: total,
                coveredBySubscription: covered,
                clientSubscriptionId: covered ? sub!.subId : null,
                commissionPercent: covered ? null : pct,
                commissionCents: commission,
              });
              if (covered) usageRows.push({ organizationId, clientSubscriptionId: sub!.subId, orderItemId: itemId, serviceId: v.id, usedAt: closedAt, isDemo: true });
              commRows.push({
                organizationId,
                staffMemberId: s.id,
                orderItemId: itemId,
                orderId,
                type: covered ? "subscription" : "service",
                baseCents: total,
                percent: covered ? null : pct,
                amountCents: commission,
                occurredAt: closedAt,
                isDemo: true,
              });
              subtotal += total;
            }
            if (chance(0.25)) {
              const p = weighted(prods.map((x) => ({ item: x, w: x.w })));
              const qty = p.priceCents < 1500 && chance(0.3) ? 2 : 1;
              p.sold += qty;
              const itemId = randomUUID();
              const total = p.priceCents * qty;
              const commission = Math.round(total * 0.1);
              itemRows.push({
                id: itemId,
                organizationId,
                orderId,
                itemType: "product",
                productId: p.id,
                description: p.name,
                staffMemberId: s.id,
                quantity: qty,
                unitPriceCents: p.priceCents,
                totalCents: total,
                commissionPercent: 10,
                commissionCents: commission,
              });
              commRows.push({ organizationId, staffMemberId: s.id, orderItemId: itemId, orderId, type: "product", baseCents: total, percent: 10, amountCents: commission, occurredAt: closedAt, isDemo: true });
              await tx.insert(stockMovements).values({ organizationId, productId: p.id, type: "sale", quantity: -qty, orderItemId: itemId, createdBy: userId, createdAt: closedAt, isDemo: true });
              subtotal += total;
            }
            const discount = subtotal > 0 && chance(0.05) ? Math.round(subtotal * 0.1) : 0;
            const tip = subtotal > 0 && chance(0.08) ? pick([500, 1000, 1500]) : 0;
            const total = subtotal - discount + tip;
            if (tip) commRows.push({ organizationId, staffMemberId: s.id, orderId, type: "tip", baseCents: tip, percent: null, amountCents: tip, occurredAt: closedAt, isDemo: true });
            orderRows.push({
              id: orderId,
              organizationId,
              number: nextNumber++,
              clientId: client.id,
              appointmentId: id,
              status: "closed",
              subtotalCents: subtotal,
              discountCents: discount,
              discountReason: discount ? "Cliente fiel" : null,
              tipCents: tip,
              tipStaffId: tip ? s.id : null,
              totalCents: total,
              cashSessionId: session.id,
              openedBy: userId,
              closedBy: userId,
              closedAt,
              createdAt: startsAt,
              isDemo: true,
            });
            apptRows[apptRows.length - 1].orderId = orderId;
            if (total > 0) {
              const kind = weighted([
                { item: "pix", w: 45 },
                { item: "credit", w: 25 },
                { item: "debit", w: 20 },
                { item: "cash", w: 10 },
              ]);
              const m = method(kind);
              const fee = Math.round((total * Number(m.feePercent)) / 100) + m.fixedFeeCents;
              payRows.push({ organizationId, orderId, paymentMethodId: m.id, amountCents: total, feeCents: fee, receivedCents: total, createdAt: closedAt });
              if (m.kind === "cash") session.cash += total;
              else session.byMethod.set(m.id, (session.byMethod.get(m.id) ?? 0) + total);
            }
          }
          cursor += Math.ceil(dur / 15) * 15;
        }
      }
    }
  }

  // ---------- caixa: sessões fechadas nos dias anteriores e a de hoje aberta ----------
  await insertMany(
    tx,
    cashSessions,
    [...sessions.entries()].map(([date, s]) => {
      const isToday = date === today;
      const expected: Record<string, number> = { cash: 10000 + s.cash, ...Object.fromEntries(s.byMethod) };
      const diff = !isToday && chance(0.12) ? pick([-500, -200, 300, -1000]) : 0;
      return {
        id: s.id,
        organizationId,
        openedAt: zonedDateTime(date, "08:45"),
        openedBy: userId,
        openingAmountCents: 10000,
        closedAt: isToday ? null : zonedDateTime(date, "20:15"),
        closedBy: isToday ? null : userId,
        expected: isToday ? null : expected,
        counted: isToday ? null : { ...expected, cash: expected.cash + diff },
        differenceCents: isToday ? null : diff,
        status: isToday ? "open" : "closed",
        isDemo: true,
      };
    }),
  );
  if (!sessions.has(today) && openDays.has(wdToday)) {
    await tx.insert(cashSessions).values({ organizationId, openedAt: zonedDateTime(today, "08:45"), openedBy: userId, openingAmountCents: 10000, status: "open", isDemo: true });
  }

  await insertMany(tx, appointments, apptRows, 200);
  await insertMany(tx, appointmentServices, apptSvcRows);
  await insertMany(tx, orders, orderRows, 200);
  await insertMany(tx, orderItems, itemRows);
  await insertMany(tx, orderPayments, payRows);
  await insertMany(tx, subscriptionUsages, usageRows);

  // Comanda aberta agora (venda de balcão).
  const walkClient = pick(people);
  const openOrderId = randomUUID();
  await tx.insert(orders).values({ id: openOrderId, organizationId, number: nextNumber++, clientId: walkClient.id, status: "open", subtotalCents: 1000, totalCents: 1000, openedBy: userId, isDemo: true });
  const beer = prods.find((p) => p.name === "Cerveja long neck")!;
  await tx.insert(orderItems).values({ organizationId, orderId: openOrderId, itemType: "product", productId: beer.id, description: beer.name, quantity: 1, unitPriceCents: 1000, totalCents: 1000 });
  await tx.update(organizations).set({ nextOrderNumber: nextNumber }).where(eq(organizations.id, organizationId));

  // ---------- estoque: entradas de fornecedor para chegar ao saldo final ----------
  const stockRows: Record<string, unknown>[] = [];
  for (const p of prods) {
    const total = p.finalStock + p.sold;
    if (total <= 0) continue;
    const first = Math.ceil(total * 0.6);
    stockRows.push({ organizationId, productId: p.id, type: "purchase", quantity: first, unitCostCents: p.costCents, supplier: "Distribuidora Barber Pro", createdBy: userId, createdAt: zonedDateTime(addDaysISO(today, -95), "10:00"), isDemo: true });
    if (total - first > 0) {
      stockRows.push({ organizationId, productId: p.id, type: "purchase", quantity: total - first, unitCostCents: p.costCents, supplier: "Distribuidora Barber Pro", createdBy: userId, createdAt: zonedDateTime(addDaysISO(today, -40), "10:00"), isDemo: true });
    }
  }
  await insertMany(tx, stockMovements, stockRows);

  // ---------- comissões: meses anteriores pagos, mês atual pendente, vales ----------
  const monthFirst = `${today.slice(0, 7)}-01`;
  const lastMonth = addMonthsISO(monthFirst, -1);
  const payoutRows: Record<string, unknown>[] = [];
  const expenseRows: Record<string, unknown>[] = [];
  const advanceRows: Record<string, unknown>[] = [];
  for (const s of staff) {
    advanceRows.push(
      { organizationId, staffMemberId: s.id, amountCents: 20000, date: addDaysISO(lastMonth, 10), note: "Vale", createdBy: userId, isDemo: true, _paid: true },
    );
  }
  advanceRows.push({ organizationId, staffMemberId: staff[1].id, amountCents: 15000, date: addDaysISO(monthFirst, Math.min(5, Number(today.slice(8)) - 1)), note: "Vale", createdBy: userId, isDemo: true });
  for (let m = -3; m <= -1; m++) {
    const mFirst = addMonthsISO(monthFirst, m);
    const mNext = addMonthsISO(mFirst, 1);
    const start = zonedDateTime(mFirst, "00:00");
    const end = zonedDateTime(mNext, "00:00");
    for (const s of staff) {
      const entries = commRows.filter((c) => c.staffMemberId === s.id && c.occurredAt >= start && c.occurredAt < end);
      if (!entries.length) continue;
      const gross = entries.reduce((a, c) => a + c.amountCents, 0);
      const adv = advanceRows.filter((a) => a._paid && a.staffMemberId === s.id && String(a.date) >= mFirst && String(a.date) < mNext);
      const advances = adv.reduce((a, x) => a + Number(x.amountCents), 0);
      const payoutId = randomUUID();
      const expenseId = randomUUID();
      const paidAt = zonedDateTime(addDaysISO(mNext, 4), "10:00");
      payoutRows.push({ id: payoutId, organizationId, staffMemberId: s.id, periodStart: mFirst, periodEnd: addDaysISO(mNext, -1), grossCents: gross, advancesCents: advances, netCents: gross - advances, paymentMethod: "Pix", paidAt: paidAt > now ? now : paidAt, paidBy: userId, expenseId, isDemo: true });
      expenseRows.push({ id: expenseId, organizationId, category: "commissions", description: `Comissões — ${s.fullName} (${mFirst.slice(5, 7)}/${mFirst.slice(0, 4)})`, amountCents: gross - advances, dueDate: addDaysISO(mNext, 4) > today ? today : addDaysISO(mNext, 4), paidAt: paidAt > now ? now : paidAt, status: "paid", isDemo: true });
      for (const e of entries) {
        e.status = "paid";
        e.payoutId = payoutId;
      }
      for (const a of adv) a.payoutId = payoutId;
    }
  }
  await insertMany(tx, commissionPayouts, payoutRows);
  await insertMany(tx, commissionEntries, commRows);
  await insertMany(
    tx,
    staffAdvances,
    advanceRows.map(({ _paid, ...a }) => (void _paid, a)),
  );

  // ---------- despesas (6 meses) ----------
  const recurring = [
    { category: "rent", description: "Aluguel", amount: () => 350000, day: 5, supplier: "Imobiliária Central" },
    { category: "energy", description: "Energia elétrica", amount: () => rand(42000, 61000), day: 10, supplier: "Companhia de Energia" },
    { category: "water", description: "Água", amount: () => rand(11000, 15500), day: 12, supplier: "Companhia de Saneamento" },
    { category: "internet", description: "Internet", amount: () => 12990, day: 15, supplier: "Provedor Fibra" },
    { category: "products", description: "Compra de produtos", amount: () => rand(80000, 125000), day: 20, supplier: "Distribuidora Barber Pro" },
    { category: "marketing", description: "Anúncios no Instagram", amount: () => 30000, day: 25, supplier: "Meta" },
    { category: "accounting", description: "Contador", amount: () => 45000, day: 8, supplier: "Escritório Contábil Exato" },
  ];
  for (let m = -5; m <= 0; m++) {
    const mFirst = addMonthsISO(monthFirst, m);
    for (const r of recurring) {
      const due = `${mFirst.slice(0, 8)}${String(r.day).padStart(2, "0")}`;
      const paid = due < today;
      expenseRows.push({
        organizationId,
        category: r.category,
        description: r.description,
        supplier: r.supplier,
        amountCents: r.amount(),
        dueDate: due,
        paidAt: paid ? zonedDateTime(due, "10:00") : null,
        status: paid ? "paid" : "pending",
        isRecurring: m === 0 && ["rent", "internet", "accounting", "marketing"].includes(r.category),
        isDemo: true,
      });
    }
  }
  await insertMany(tx, expenses, expenseRows);

  // ---------- clube: cobranças (pagas, exceto as 3 em atraso) ----------
  const pix = method("pix");
  const subsInserted = await tx.select().from(clientSubscriptions).where(and(eq(clientSubscriptions.organizationId, organizationId), eq(clientSubscriptions.isDemo, true)));
  for (const sub of subsInserted) await syncSubscription(tx, sub, settings.clubToleranceDays, today);
  const charges = await tx.select().from(subscriptionCharges).where(and(eq(subscriptionCharges.organizationId, organizationId), eq(subscriptionCharges.isDemo, true)));
  const overdueSubs = new Set(subscribers.slice(24, 27).map((c) => c.sub!.subId));
  for (const ch of charges) {
    const latestOfOverdue = overdueSubs.has(ch.clientSubscriptionId) && ch.dueDate > addDaysISO(today, -15);
    if (ch.dueDate <= today && !latestOfOverdue) {
      await tx.update(subscriptionCharges).set({ status: "paid", paidAt: zonedDateTime(ch.dueDate, "10:00"), paymentMethodId: pix?.id ?? null }).where(eq(subscriptionCharges.id, ch.id));
    }
  }
  const refreshed = await tx.select().from(clientSubscriptions).where(and(eq(clientSubscriptions.organizationId, organizationId), eq(clientSubscriptions.isDemo, true)));
  for (const sub of refreshed) await syncSubscription(tx, sub, settings.clubToleranceDays, today);
  const cancelled = subscribers[27]?.sub;
  if (cancelled) {
    await tx
      .update(clientSubscriptions)
      .set({ status: "cancelled", cancelledAt: zonedDateTime(cancelled.cancelledAt!, "15:00"), cancelReason: "Mudou de cidade" })
      .where(eq(clientSubscriptions.id, cancelled.subId));
    await tx.delete(subscriptionCharges).where(and(eq(subscriptionCharges.clientSubscriptionId, cancelled.subId), eq(subscriptionCharges.status, "pending")));
  }
  await tx.insert(subscriptionRequests).values({ organizationId, planId: plans[0].id, name: "Rodrigo Teixeira", phoneWhatsapp: phone(), isDemo: true });

  // ---------- fidelidade ----------
  const corte = byName("Corte masculino");
  await tx
    .update(organizationSettings)
    .set({ loyaltyEnabled: true, loyaltyStampsRequired: 10, loyaltyRewardType: "free_service", loyaltyRewardServiceId: corte?.id ?? null })
    .where(eq(organizationSettings.organizationId, organizationId));
  const loyaltyTx: Record<string, unknown>[] = [];
  const cards: Record<string, unknown>[] = [];
  const closedByClient = new Map<string, { orderId: string; at: Date }[]>();
  for (const o of orderRows) {
    const list = closedByClient.get(String(o.clientId)) ?? [];
    list.push({ orderId: String(o.id), at: o.closedAt as Date });
    closedByClient.set(String(o.clientId), list);
  }
  for (const [clientId, list] of closedByClient) {
    list.sort((a, b) => a.at.getTime() - b.at.getTime());
    let redeemed = 0;
    list.forEach((o, i) => {
      loyaltyTx.push({ organizationId, clientId, orderId: o.orderId, type: "earn", stamps: 1, createdAt: o.at, isDemo: true });
      if (i === 10 && chance(0.6)) {
        loyaltyTx.push({ organizationId, clientId, orderId: o.orderId, type: "redeem", stamps: 1, createdAt: o.at, isDemo: true });
        redeemed++;
      }
    });
    cards.push({ organizationId, clientId, stamps: list.length % 10, rewardsAvailable: Math.max(0, Math.floor(list.length / 10) - redeemed), isDemo: true });
  }
  await insertMany(tx, loyaltyTransactions, loyaltyTx);
  await insertMany(tx, loyaltyCards, cards);

  // ---------- avaliações ----------
  const recent = completed.filter((c) => c.endsAt.getTime() > now.getTime() - 75 * 86_400_000 && c.endsAt.getTime() < now.getTime() - 3 * 3600_000);
  const reviewRows: Record<string, unknown>[] = [];
  let publicCount = 0;
  for (const c of recent.sort(() => Math.random() - 0.5).slice(0, 120)) {
    const rating = weighted([
      { item: 5, w: 79 },
      { item: 4, w: 15 },
      { item: 3, w: 3 },
      { item: 2, w: 2 },
      { item: 1, w: 1 },
    ]);
    const low = rating <= 3 ? pick(LOW) : null;
    const comment = low ? low.comment : chance(0.6) ? pick(GOOD_COMMENTS) : null;
    const isPublic = rating === 5 && !!comment && publicCount < 20;
    if (isPublic) publicCount++;
    reviewRows.push({
      organizationId,
      appointmentId: c.id,
      clientId: c.clientId,
      staffMemberId: c.staffId,
      rating,
      tags: low ? low.tags : [...new Set(Array.from({ length: rand(1, 3) }, () => pick(TAGS)))],
      comment,
      isPublic,
      internalNote: low ? low.note : null,
      createdAt: new Date(c.endsAt.getTime() + 2 * 3600_000),
      isDemo: true,
    });
  }
  await insertMany(tx, reviews, reviewRows);

  // ---------- comunicação, fila, lista de espera, avisos ----------
  const tpl = (key: string) => templates.find((t) => t.key === key);
  const logs: Record<string, unknown>[] = [];
  for (let i = 0; i < 40; i++) {
    const c = pick(people);
    const t = tpl(pick(["reminder_day_before", "after_visit", "time_to_return", "birthday"]));
    logs.push({ organizationId, templateId: t?.id ?? null, clientId: c.id, toAddress: c.phone, body: (t?.body ?? "Olá!").replaceAll("{{primeiro_nome}}", c.name.split(" ")[0]).replaceAll("{{barbearia}}", org.name), sentBy: userId, createdAt: new Date(now.getTime() - rand(1, 30) * 86_400_000), isDemo: true });
  }
  await insertMany(tx, messageLogs, logs);
  if (settings.operationMode !== "appointments" && openDays.has(wdToday)) {
    const a = pick(people);
    const b = pick(people.filter((p) => p !== a));
    await insertMany(tx, walkInQueue, [
      { organizationId, clientId: a.id, displayName: a.name, serviceIds: [corte?.id ?? svcs[0].id], position: 1, arrivedAt: new Date(now.getTime() - 12 * 60_000), isDemo: true },
      { organizationId, clientId: b.id, displayName: b.name, serviceIds: [byName("Barba")?.id ?? svcs[0].id], position: 2, arrivedAt: new Date(now.getTime() - 4 * 60_000), isDemo: true },
    ]);
  }
  await insertMany(
    tx,
    waitlistEntries,
    [1, 2, 3].map((d) => ({ organizationId, clientId: pick(people).id, date: addDaysISO(today, d), period: pick(["morning", "afternoon", "evening"] as const), serviceIds: [corte?.id ?? svcs[0].id], isDemo: true })),
  );
  const lowReview = reviewRows.find((r) => Number(r.rating) <= 2);
  await insertMany(tx, notifications, [
    { organizationId, userId, type: "online_booking", title: "Novo agendamento online", body: `${pick(people).name} agendou para amanhã.`, link: "/app/agenda", isDemo: true },
    { organizationId, userId, type: "subscription_request", title: "Pedido de assinatura do clube", body: "Rodrigo Teixeira quer assinar o Clube Corte.", link: "/app/clube", isDemo: true },
    ...(lowReview ? [{ organizationId, userId, type: "low_review", title: `Nova avaliação de ${lowReview.rating} estrela(s)`, body: String(lowReview.comment ?? ""), link: "/app/avaliacoes", isDemo: true }] : []),
  ]);

  // ---------- números dos clientes (visitas, gasto, retorno, faltas) ----------
  const noShows = new Map<string, number>();
  for (const a of apptRows) if (a.status === "no_show") noShows.set(String(a.clientId), (noShows.get(String(a.clientId)) ?? 0) + 1);
  for (const c of people) {
    await refreshClientStats(tx, c.id);
    const n = noShows.get(c.id);
    if (n) await tx.update(clients).set({ noShowCount: n }).where(and(eq(clients.id, c.id), eq(clients.onlineBookingBlocked, false)));
  }

  return { clients: people.length, appointments: apptRows.length, orders: orderRows.length, reviews: reviewRows.length };
}
