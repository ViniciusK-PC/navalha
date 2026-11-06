// Teste de ponta a ponta da Fase 3 (gestão). Rode com o servidor ligado: node scripts/teste-fase-3.mjs
import { BASE, check, Client, finish, section, unique } from "./lib/client.mjs";
import { createBarbershop, nextOpenDate, PASSWORD } from "./lib/setup.mjs";

const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const addDays = (d, n) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const ok = (g) => g.status === 200 && !g.body.includes("Algo deu errado");
const errOf = (g) => g.location ?? g.body.match(/digest[^<]{0,200}|Error[^<]{0,300}/)?.[0];

// ------------------------------------------------------------------
section("Preparação");
const { owner, slug, services } = await createBarbershop("f3");
const corte = services["Corte masculino"];
let r = await owner.action("/app/clientes", "saveClient", {
  fullName: "João Teste", phoneWhatsapp: "(48) 99700-1122", email: "", birthDate: "", cpf: "", gender: "", source: "",
  preferredStaffId: "", tags: "", notes: "", marketingConsent: true,
});
check(r.result?.ok, "cliente cadastrado", r.result);
const clientId = r.result?.data?.id;
const finance = await owner.get("/app/financeiro");
const methods = Object.fromEntries(
  [...finance.body.matchAll(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"organizationId\\":\\"[0-9a-f-]{36}\\",\\"kind\\":\\"(pix|cash|debit|credit|credit_installments)\\"/g)].map((m) => [m[2], m[1]]),
);
check(!!methods.pix, "formas de pagamento encontradas", methods);

// ------------------------------------------------------------------
section("1. Clube de assinatura");
r = await owner.action("/app/clube", "savePlan", {
  name: "Clube Teste", description: "", price: "89,90", minDaysBetweenUses: 0, allowedWeekdays: [],
  services: [{ serviceId: corte, enabled: true, quantity: "" }], staffIds: [], isActive: true, showPublic: true,
});
check(r.result?.ok, "plano criado", r.result);
const planId = r.result?.data?.id;
const start = addDays(today, -62);
r = await owner.action("/app/clube", "createSubscription", { clientId, planId, startDate: start, dueDay: Number(start.slice(8)) });
check(r.result?.ok, "assinatura criada há 62 dias", r.result);
const subId = r.result?.data?.id;
const chargeIds = async () => {
  const page = await owner.get("/app/clube");
  const re = new RegExp(`\\\\"id\\\\":\\\\"([0-9a-f-]{36})\\\\",\\\\"clientId\\\\":\\\\"${clientId}\\\\",\\\\"clientName\\\\":\\\\"[^\\\\]*\\\\",\\\\"clientPhone\\\\":[^,]*,\\\\"planName\\\\"`, "g");
  return { ids: [...page.body.matchAll(re)].map((m) => m[1]), body: page.body };
};
let c = await chargeIds();
check(c.ids.length === 3, `uma cobrança por ciclo (3 ciclos): ${c.ids.length}`);
check(new RegExp(`\\\\"id\\\\":\\\\"${subId}\\\\"[^}]*?\\\\"status\\\\":\\\\"suspended\\\\"`).test(c.body), "assinatura suspensa após a tolerância");
await owner.action("/app/clube", "generateCharges");
r = await owner.action("/app/clube", "generateCharges");
check(r.result?.ok, "gerar cobranças de novo", r.result);
c = await chargeIds();
check(c.ids.length === 3, `sem cobranças duplicadas: ${c.ids.length}`);
for (const id of c.ids) await owner.action("/app/clube", "registerChargePayment", id, methods.pix);
c = await chargeIds();
check(new RegExp(`\\\\"id\\\\":\\\\"${subId}\\\\"[^}]*?\\\\"status\\\\":\\\\"active\\\\"`).test(c.body), "pagou tudo: assinatura ativa de novo");
r = await owner.action("/app/clube", "registerChargePayment", c.ids[0], methods.pix);
check(r.result?.ok === false, "não paga a mesma cobrança duas vezes", r.result);

// ------------------------------------------------------------------
section("2. Fidelidade");
r = await owner.action("/app/fidelidade", "saveLoyaltySettings", { enabled: true, stampsRequired: 10, minAmount: "0,00", rewardServiceId: corte, validityMonths: 12 });
check(r.result?.ok, "cartão fidelidade ligado", r.result);
check(ok(await owner.get("/app/fidelidade")), "página de fidelidade abre");

// ------------------------------------------------------------------
section("3. Financeiro e rotinas diárias");
const lastMonthDay = `${addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)}-10`;
r = await owner.action("/app/financeiro", "saveExpense", {
  category: "rent", description: `Aluguel teste ${unique}`, supplier: "", amount: "1.000,00", dueDate: lastMonthDay, paid: true, isRecurring: true,
});
check(r.result?.ok, "despesa recorrente lançada no mês passado", r.result);
r = await owner.action("/app/configuracoes/dados", "runMaintenanceNow");
check(r.result?.ok && r.result.data.expenses >= 1, `rotinas criaram as próximas despesas (${r.result?.data?.expenses})`, r.result);
const nextMonth = addDays(`${today.slice(0, 7)}-28`, 7).slice(0, 7);
const fin = await owner.get(`/app/financeiro?mes=${nextMonth}`);
check(fin.body.includes(`Aluguel teste ${unique}`), "despesa do próximo mês já aparece");
r = await owner.action("/app/configuracoes/dados", "runMaintenanceNow");
check(r.result?.ok && r.result.data.expenses === 0, "rodar de novo não duplica despesas", r.result?.data);

// ------------------------------------------------------------------
section("4. Comunicação");
const tomorrow = addDays(today, 1);
const tomorrowOpen = new Date(`${tomorrow}T12:00:00Z`).getUTCDay() !== 0;
const ownerStaffId = (await owner.get(`/b/${slug}`)).body.match(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"name\\":\\"Dono f3\\"/)?.[1];
let apptId = null;
if (tomorrowOpen) {
  r = await owner.action("/app/agenda", "createAppointment", { clientId, staffMemberId: ownerStaffId, date: tomorrow, time: "11:00", serviceIds: [corte], notes: "", internalNotes: "", confirmed: false });
  check(r.result?.ok, "agendamento para amanhã", r.result);
  apptId = r.result?.data?.id;
  let com = await owner.get("/app/comunicacao");
  check(ok(com) && com.body.includes(apptId), "lembrete de amanhã na fila do WhatsApp");
  await owner.action("/app/comunicacao", "logMessage", { clientId, templateId: null, body: "Lembrete", appointmentId: apptId });
  com = await owner.get("/app/comunicacao");
  check(!com.body.includes(`\\"appointmentId\\":\\"${apptId}\\"`), "depois de enviado, sai da fila de lembretes");
}
r = await owner.action("/app/comunicacao", "saveTemplate", { name: "Promoção de terça", category: "campanha", body: "Oi {{primeiro_nome}}! Terça tem desconto.", isActive: true });
check(r.result?.ok, "modelo de mensagem criado", r.result);
const com2 = await owner.get("/app/comunicacao");
const birthdayTpl = com2.body.match(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"organizationId\\":\\"[0-9a-f-]{36}\\",\\"key\\":\\"birthday\\"/)?.[1];
r = await owner.action("/app/comunicacao", "deleteTemplate", birthdayTpl);
check(r.result?.ok === false, "modelo padrão não pode ser excluído", r.result);
r = await owner.action("/app/comunicacao", "loadCampaign", { segment: "todos", templateId: birthdayTpl });
check(Array.isArray(r.result) && r.result.some((i) => i.clientId === clientId), "campanha lista quem aceitou mensagens", r.result);

// ------------------------------------------------------------------
section("5. Dados de demonstração");
const demo = await createBarbershop("f3demo");
const boss = demo.owner;
r = await boss.action("/app", "seedDemoData");
check(r.result?.ok && r.result.data.clients >= 150, `demonstração criada (${JSON.stringify(r.result?.data)})`, r.result);
r = await boss.action("/app", "seedDemoData");
check(r.result?.ok === false, "não cria a demonstração duas vezes", r.result);
const home = await boss.get("/app");
check(ok(home) && home.body.includes("Agora na barbearia") && home.body.includes("Radar de retorno"), "Início da administração completo", errOf(home));
check(home.body.includes("Você está usando dados de demonstração"), "faixa de dados de demonstração");
for (const p of ["/app/agenda", "/app/clientes", "/app/clube", "/app/fidelidade", "/app/comissoes", "/app/financeiro", "/app/comunicacao", "/app/avaliacoes", "/app/comandas", "/app/caixa", "/app/produtos", "/app/fila", "/app/equipe", "/app/notificacoes"]) {
  const g = await boss.get(p);
  check(ok(g), `${p} abre com os dados de exemplo`, errOf(g));
}
const pub = await boss.get(`/b/${demo.slug}`);
const matheus = pub.body.match(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"name\\":\\"Matheus( Lima)?\\"/)?.[1];
check(!!matheus, "barbeiro de exemplo na página pública");

// ------------------------------------------------------------------
section("6. Comissões");
r = await boss.action("/app/comissoes", "loadStatement", matheus, { from: addDays(today, -40), to: today });
check(r.status === 200 && r.raw.includes("amountCents"), "extrato do barbeiro carrega");
r = await boss.action("/app/comissoes", "payCommissions", { staffMemberId: matheus, from: addDays(today, -40), to: today, paymentMethod: "Pix" });
check(r.result?.ok && r.result.data.netCents > 0, "comissões pagas (vales descontados)", r.result);
r = await boss.action("/app/comissoes", "payCommissions", { staffMemberId: matheus, from: addDays(today, -40), to: today, paymentMethod: "Pix" });
check(r.result?.ok === false, "não paga duas vezes o mesmo período", r.result);
const fin2 = await boss.get("/app/financeiro");
check(fin2.body.includes("Comissão de Matheus Lima"), "pagamento virou despesa no financeiro");

// ------------------------------------------------------------------
section("7. Avaliações");
const rev = await boss.get("/app/avaliacoes?periodo=ano");
const reviewId = rev.body.match(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"organizationId\\":\\"[0-9a-f-]{36}\\",\\"appointmentId\\"/)?.[1];
check(ok(rev) && !!reviewId, "lista de avaliações com médias", errOf(rev));
r = await boss.action("/app/avaliacoes", "setReviewPublic", reviewId, true);
check(r.result?.ok, "avaliação marcada para a página de agendamento", r.result);
r = await boss.action("/app/avaliacoes", "saveReviewNote", { id: reviewId, note: "Ligamos para o cliente." });
check(r.result?.ok, "tratativa registrada", r.result);

// ------------------------------------------------------------------
section("8. Relatórios");
for (const aba of ["faturamento", "agenda", "clientes", "equipe", "produtos", "clube"]) {
  const g = await boss.get(`/app/relatorios?aba=${aba}&periodo=3-meses`);
  check(ok(g) && g.body.includes("Exportar CSV"), `relatório ${aba}`, errOf(g));
}

// ------------------------------------------------------------------
section("9. Visualizar como");
r = await boss.action("/app", "startViewAs", { role: "barber", staffId: matheus });
check(!!r.redirect, "entrou na visualização como barbeiro", r.raw.slice(0, 200));
let v = await boss.get("/app");
check(v.body.includes("Você está visualizando como") && v.body.includes("Minha agenda de hoje"), "vê o “Meu dia” do barbeiro", errOf(v));
r = await boss.action("/app/financeiro", "saveExpense", { category: "other", description: "Teste", supplier: "", amount: "10,00", dueDate: today, paid: false, isRecurring: false });
check(r.result?.ok === false && r.result.error.includes("visualização"), "visualização é somente leitura", r.result);
r = await boss.action("/app", "startViewAs", { role: "receptionist" });
v = await boss.get("/app");
check(v.body.includes("Comandas abertas") && v.body.includes("Agenda de hoje"), "vê o Início da recepção");
await boss.action("/app", "stopViewAs");
v = await boss.get("/app");
check(!v.body.includes("Você está visualizando como") && v.body.includes("Agora na barbearia"), "saiu da visualização");

// ------------------------------------------------------------------
section("10. Configurações");
for (const p of ["perfil", "notificacoes", "barbearia", "identidade-visual", "agendamento", "pagamentos", "comissoes", "clube-fidelidade", "permissoes", "integracoes", "assinatura", "dados"]) {
  const g = await boss.get(`/app/configuracoes/${p}`);
  check(ok(g), `configurações › ${p}`, errOf(g));
}
r = await boss.action("/app/configuracoes/agendamento", "saveBookingSettings", {
  onlineBookingEnabled: true, operationMode: "both", slotIntervalMin: 20, minAdvanceMin: 30, maxAdvanceDays: 45, bufferMin: 5, allowChooseBarber: true,
  cancelDeadlineHours: 3, maxFutureBookingsPerClient: 3, blockAfterNoShows: 2, confirmationMessage: "Chegue 5 min antes", googleReviewUrl: "",
});
check(r.result?.ok, "agendamento online salvo", r.result);
r = await boss.action("/app/configuracoes/permissoes", "savePermissionSettings", { barbersSeeClientPhone: true, barbersCanCheckout: false, barbersCanBlockTime: true, barbersSeeTotalRevenue: false });
check(r.result?.ok, "permissões da equipe salvas", r.result);
r = await boss.action("/app/configuracoes/integracoes", "registerInterest", "nfse");
check(r.result?.ok, "“Quero ser avisado” registrado", r.result);
r = await boss.action("/app/configuracoes/assinatura", "requestPlanChange", "barbearia", "anual");
check(r.result?.ok, "pedido de mudança de plano", r.result);
const zip = await fetch(BASE + "/app/configuracoes/dados/exportar", { headers: { cookie: boss.cookieHeader() } });
const buf = Buffer.from(await zip.arrayBuffer());
check(zip.status === 200 && buf.subarray(0, 2).toString() === "PK" && buf.length > 10_000, `exportação em ZIP (${buf.length} bytes)`);

// ------------------------------------------------------------------
section("11. Portal do cliente");
const guest = new Client();
const date = nextOpenDate(3);
const slots = await guest.action(`/b/${demo.slug}`, "getPublicSlots", { slug: demo.slug, serviceIds: [demo.services["Corte masculino"]], staffMemberId: null, date });
r = await guest.action(`/b/${demo.slug}`, "createPublicBooking", {
  slug: demo.slug, serviceIds: [demo.services["Corte masculino"]], staffMemberId: null, date, time: slots.result?.slots?.[0]?.time,
  fullName: "Cliente Portal", whatsapp: "(48) 98888-7766", email: "", notes: "", privacyConsent: true, marketingConsent: true, website: "",
});
check(r.result?.ok, "agendou pela página pública", r.result);
const token = r.result?.data?.token;
const email = `cliente.${unique}@barbearia.test`;
r = await guest.action(`/cliente/criar-conta?t=${encodeURIComponent(token)}`, "createClientAccount", { token, email, password: PASSWORD, confirmPassword: PASSWORD });
check(!!r.redirect, "conta de cliente criada pelo link do agendamento", r.raw.slice(0, 200));
for (const p of ["/cliente", "/cliente/agendar", "/cliente/historico", "/cliente/assinatura", "/cliente/fidelidade", "/cliente/perfil"]) {
  const g = await guest.get(p);
  check(ok(g), `portal ${p}`, errOf(g));
}
check((await guest.get("/cliente")).body.includes("Seu próximo horário"), "portal mostra o próximo horário");
const asStaff = await guest.get("/app");
check(asStaff.status === 307 && asStaff.location?.includes("/cliente"), "cliente não entra no painel da barbearia");
r = await guest.action("/cliente/perfil", "updateClientProfile", { fullName: "Cliente Portal", whatsapp: "(48) 98888-7766", email, birthDate: "1991-02-03", marketing: false });
check(r.result?.ok, "cliente atualiza o perfil", r.result);
const portalClientId = (await boss.get("/app/clientes?q=Cliente%20Portal")).body.match(/\/app\/clientes\/([0-9a-f-]{36})/)?.[1];
r = await boss.action("/app/clientes", "startViewAs", { role: "client", clientId: portalClientId });
v = await boss.get("/cliente");
check(ok(v) && v.body.includes("Você está visualizando como"), "administrador vê o portal do cliente (prévia)", errOf(v));
await boss.action("/cliente", "stopViewAs");
r = await guest.action("/cliente/perfil", "deleteMyAccount", "EXCLUIR");
check(!!r.redirect, "cliente exclui a própria conta (LGPD)");

// ------------------------------------------------------------------
section("12. Plataforma, página inicial e app");
check((await boss.get("/plataforma")).status === 404, "painel da plataforma fechado para quem não é administrador");
const landing = await new Client().get("/");
check(ok(landing) && landing.body.includes("Agenda cheia, cadeira girando e caixa no controle."), "página inicial no ar");
const manifest = await fetch(BASE + "/manifest.webmanifest");
check(manifest.status === 200 && (await manifest.text()).includes("Navalha"), "app instalável (manifesto)");

// ------------------------------------------------------------------
section("13. Remover demonstração");
r = await boss.action("/app/configuracoes/dados", "clearDemoData");
check(r.result?.ok, "dados de demonstração removidos", r.result);
const after = await boss.get("/app");
check(ok(after) && !after.body.includes("Você está usando dados de demonstração"), "painel limpo, sem a faixa de demonstração", errOf(after));
const clientsAfter = await boss.get("/app/clientes?q=Matheus");
check(ok(clientsAfter), "clientes abre depois da remoção");

finish();
