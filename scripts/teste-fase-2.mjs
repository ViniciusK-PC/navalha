// Teste de ponta a ponta da Fase 2 (operação). Rode com o servidor ligado: node scripts/teste-fase-2.mjs
import { check, Client, finish, section, unique } from "./lib/client.mjs";
import { createBarbershop, nextOpenDate, PASSWORD } from "./lib/setup.mjs";

section("Preparação");
const shop = await createBarbershop("a2");
const { owner, slug, services, staff } = shop;
check(Object.keys(services).length === 3 && Object.keys(staff).length === 2, "barbearia pronta com serviços e 2 barbeiros", { services, staff });
const corte = services["Corte masculino"];
const barba = services["Barba"];
const ownerStaff = staff["Dono a2"];
const diego = staff["Diego Santos"];

// ------------------------------------------------------------------
section("1. Clientes");
let r = await owner.action("/app/clientes", "saveClient", {
  fullName: "João Pedro Nunes", phoneWhatsapp: "(48) 99876-5432", email: "joao@cliente.test", birthDate: "1990-03-15",
  cpf: "", gender: "", source: "instagram", preferredStaffId: "", tags: "VIP, prefere manhã", notes: "", marketingConsent: true,
});
check(r.result?.ok, "cliente cadastrado", r.result);
const joao = r.result?.data?.id;

r = await owner.action("/app/clientes", "saveClient", {
  fullName: "Outro João", phoneWhatsapp: "48 99876-5432", email: "", birthDate: "", cpf: "", gender: "", source: "",
  preferredStaffId: "", tags: "", notes: "", marketingConsent: false,
});
check(r.result?.ok === false && r.result.fieldErrors?.phoneWhatsapp?.includes("João Pedro Nunes"), "WhatsApp duplicado é bloqueado", r.result);

r = await owner.action("/app/clientes", "saveClient", {
  fullName: "CPF Errado", phoneWhatsapp: "(48) 99111-2222", email: "", birthDate: "", cpf: "111.111.111-11", gender: "", source: "",
  preferredStaffId: "", tags: "", notes: "", marketingConsent: false,
});
check(r.result?.ok === false && r.result.fieldErrors?.cpf, "CPF inválido é recusado", r.result);

const list = await owner.get("/app/clientes?q=joao");
check(list.body.includes("João Pedro Nunes"), "busca “joao” encontra “João Pedro Nunes”");

r = await owner.action("/app/clientes/importar", "importClients", [
  { fullName: "Carlos Souza", phoneWhatsapp: "(11) 98765-4321", email: "carlos@x.test", birthDate: "15/03/1990" },
  { fullName: "Rafael Oliveira", phoneWhatsapp: "11987650000" },
  { fullName: "Sem Telefone", phoneWhatsapp: "123" },
  { fullName: "Duplicado", phoneWhatsapp: "(48) 99876-5432" },
]);
check(r.result?.ok && r.result.data.imported === 2 && r.result.data.errors.length === 2, "importação: 2 importados e 2 com erro", r.result);

r = await owner.action(`/app/clientes/${joao}`, "savePreferences", {
  clientId: joao, hair: { sides: "máquina 1", fade: "navalhado" }, beard: { razor: "sim" }, sensitivities: "", notes: "Gosta de conversar",
});
check(r.result?.ok, "ficha do corte salva", r.result);
const profile = await owner.get(`/app/clientes/${joao}`);
check(profile.body.includes("máquina 1"), "ficha aparece no perfil do cliente");

const dup = await owner.action("/app/clientes", "quickCreateClient", { fullName: "Joao P. Nunes", phoneWhatsapp: "(48) 99555-0000" });
r = await owner.action(`/app/clientes/${joao}`, "mergeClients", joao, dup.result?.data?.id);
check(r.result?.ok, "cadastro duplicado mesclado", r.result);

// ------------------------------------------------------------------
section("2. Agenda");
const date = nextOpenDate(2);
r = await owner.action("/app/agenda", "getSlots", { date, serviceIds: [corte], staffMemberId: diego });
check(Array.isArray(r.result) && r.result.some((s) => s.time === "10:00"), "horários livres calculados", r.result?.slice?.(0, 3));

r = await owner.action("/app/agenda", "createAppointment", {
  clientId: joao, staffMemberId: diego, date, time: "10:00", serviceIds: [corte], notes: "", internalNotes: "", confirmed: false,
});
check(r.result?.ok, "agendamento criado", r.result);
const appt1 = r.result?.data?.id;

r = await owner.action("/app/agenda", "createAppointment", {
  clientId: joao, staffMemberId: diego, date, time: "10:20", serviceIds: [barba], notes: "", internalNotes: "",
});
check(r.result?.ok === false && r.result.error.includes("não está mais disponível"), "horário sobreposto é bloqueado", r.result);

r = await owner.action("/app/agenda", "getSlots", { date, serviceIds: [corte], staffMemberId: diego });
check(!r.result.some((s) => s.time === "10:00" || s.time === "10:15"), "horário ocupado sai da lista", r.result?.slice?.(0, 6));

r = await owner.action("/app/agenda", "rescheduleAppointment", { appointmentId: appt1, staffMemberId: ownerStaff, date, time: "11:00" });
check(r.result?.ok, "reagendado para outro barbeiro", r.result);

r = await owner.action("/app/agenda", "updateAppointmentStatus", { appointmentId: appt1, status: "confirmed", reason: "" });
check(r.result?.ok, "confirmado", r.result);
r = await owner.action("/app/agenda", "updateAppointmentStatus", { appointmentId: appt1, status: "cancelled", reason: "" });
check(r.result?.ok === false, "cancelar exige motivo", r.result);
r = await owner.action("/app/agenda", "updateAppointmentStatus", { appointmentId: appt1, status: "no_show", reason: "" });
check(r.result?.ok, "falta registrada", r.result);

r = await owner.action("/app/agenda", "blockTime", {
  staffMemberId: diego, date, start: "15:00", end: "16:00", reason: "appointment", note: "Médico", recursWeekly: false,
});
check(r.result?.ok, "bloqueio de horário", r.result);
r = await owner.action("/app/agenda", "getSlots", { date, serviceIds: [barba], staffMemberId: diego });
check(!r.result.some((s) => s.time === "15:00" || s.time === "15:30"), "bloqueio remove horários", r.result?.length);

const agenda = await owner.get(`/app/agenda?data=${date}`);
check(agenda.status === 200 && agenda.body.includes("Médico"), "agenda do dia carrega com bloqueio");

r = await owner.action("/app/agenda", "addToWaitlist", { clientId: joao, date, period: "morning", serviceIds: [corte], preferredStaffId: "", notes: "" });
check(r.result?.ok, "cliente na lista de espera", r.result);

// ------------------------------------------------------------------
section("3. Página pública de agendamento");
const pub = await new Client().get(`/b/${slug}`);
check(pub.status === 200 && pub.body.includes("Corte masculino"), "página /b/ abre sem login");

const visitor1 = new Client();
const visitor2 = new Client();
r = await visitor1.action(`/b/${slug}`, "getPublicSlots", { slug, serviceIds: [corte], staffMemberId: null, date });
const freeTime = r.result?.slots?.find((s) => s.time >= "13:00")?.time;
check(!!freeTime, "horários públicos disponíveis", r.result?.slots?.length);

const booking = (who, name, phone) =>
  who.action(`/b/${slug}`, "createPublicBooking", {
    slug, serviceIds: [corte], staffMemberId: diego, date, time: freeTime, fullName: name, whatsapp: phone,
    email: "", notes: "", privacyConsent: true, marketingConsent: true, website: "",
  });
const [b1, b2] = await Promise.all([booking(visitor1, "Lucas Almeida", "(48) 99700-0001"), booking(visitor2, "Gabriel Pereira", "(48) 99700-0002")]);
const oks = [b1, b2].filter((x) => x.result?.ok);
const conflict = [b1, b2].find((x) => !x.result?.ok);
check(oks.length === 1 && conflict?.result?.error?.includes("acabou de ser reservado"), "dois agendamentos simultâneos: um entra, outro recebe aviso", [b1.result, b2.result]);
const token = oks[0]?.result?.data?.token;

r = await visitor1.action(`/b/${slug}`, "createPublicBooking", {
  slug, serviceIds: [corte], staffMemberId: null, date, time: "13:00", fullName: "Robô", whatsapp: "(48) 99700-0009",
  email: "", notes: "", privacyConsent: true, marketingConsent: false, website: "http://spam",
});
check(r.result?.ok === false, "campo armadilha bloqueia robôs", r.result);

const manage = await new Client().get(`/a/${token}`);
check(manage.status === 200 && manage.body.includes("Corte masculino"), "link de gerenciamento abre");
const anon = new Client();
r = await anon.action(`/a/${token}`, "confirmByClient", token);
check(r.result?.ok, "cliente confirmou presença", r.result);
r = await anon.action(`/a/${token}`, "getManageSlots", token, date);
const newTime = r.result?.find((t) => t >= "17:00");
r = await anon.action(`/a/${token}`, "rescheduleByClient", token, date, newTime);
check(r.result?.ok, "cliente reagendou", r.result);
r = await anon.action(`/a/${token}`, "cancelByClient", token, "Imprevisto");
check(r.result?.ok, "cliente cancelou", r.result);
const fake = await new Client().get(`/a/${token.slice(0, -3)}abc`);
check(fake.body.includes("Link inválido"), "link adulterado é recusado");

const home = await owner.get("/app/notificacoes");
check(home.status === 200 || home.status === 404, "notificações geradas (página verificada na fase de notificações)");

// ------------------------------------------------------------------
section("4. Permissões");
const other = await createBarbershop("b2", { extraBarbers: [] });
r = await other.owner.action("/app/agenda", "updateAppointmentStatus", { appointmentId: appt1, status: "scheduled", reason: "" });
check(r.result?.ok === false, "outra barbearia não altera agendamentos desta", r.result);
r = await other.owner.action("/app/agenda", "loadAppointmentDetail", appt1);
check(r.result === null || r.result === undefined || r.result === "$undefined", "outra barbearia não vê detalhes do agendamento", r.result);

// ------------------------------------------------------------------
section("5. Produtos, comandas, Pix e caixa");
r = await owner.action("/app/caixa", "openCash", 10000);
check(r.result?.ok, "caixa aberto com R$ 100,00 de troco", r.result);

r = await owner.action("/app/produtos", "saveProduct", {
  name: "Pomada matte", category: "hair", brand: "Navalha", barcode: "", cost: "20,00", price: "45,00", minStock: 2,
  initialStock: 5, commissionPercent: "", internalUse: false, isActive: true, imageUrl: null,
});
check(r.result?.ok, "produto cadastrado com estoque inicial", r.result);
const pomada = r.result?.data?.id;

const day3 = nextOpenDate(3);
r = await owner.action("/app/agenda", "createAppointment", {
  clientId: joao, staffMemberId: diego, date: day3, time: "09:00", serviceIds: [corte], notes: "", internalNotes: "",
});
const apptForOrder = r.result?.data?.id;
r = await owner.action("/app/comandas", "openOrder", { appointmentId: apptForOrder });
check(r.result?.ok, "comanda aberta a partir do agendamento", r.result);
const orderId = r.result?.data?.id;
r = await owner.action(`/app/comandas/${orderId}`, "addProductItem", { orderId, productId: pomada, quantity: 1, staffMemberId: diego });
check(r.result?.ok, "produto adicionado à comanda", r.result);

let orderPage = await owner.get(`/app/comandas/${orderId}`);
const methods = Object.fromEntries(
  [...orderPage.body.matchAll(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"kind\\":\\"(pix|cash|debit|credit|credit_installments)\\"/g)].map((m) => [m[2], m[1]]),
);
check(orderPage.body.includes("Corte masculino") && methods.pix && methods.cash, "comanda mostra o serviço e as formas de pagamento", methods);

r = await owner.action(`/app/comandas/${orderId}`, "closeOrder", {
  orderId, payments: [{ paymentMethodId: methods.pix, amountCents: 4500 }, { paymentMethodId: methods.cash, amountCents: 4000, receivedCents: 5000 }],
});
check(r.result?.ok === false && r.result.error.includes("soma dos pagamentos"), "pagamento menor que o total é recusado", r.result);
r = await owner.action(`/app/comandas/${orderId}`, "closeOrder", {
  orderId, payments: [{ paymentMethodId: methods.pix, amountCents: 4500 }, { paymentMethodId: methods.cash, amountCents: 4500, receivedCents: 5000 }],
});
check(r.result?.ok && r.result.data.totalCents === 9000, "comanda fechada: metade Pix, metade dinheiro com troco", r.result);

orderPage = await owner.get(`/app/comandas/${orderId}`);
check(orderPage.body.includes("\\\"commissionCents\\\":2250") && orderPage.body.includes("\\\"commissionCents\\\":450"), "comissões calculadas (50% serviço, 10% produto)");
check(orderPage.body.includes("\\\"changeCents\\\":500"), "troco de R$ 5,00 registrado");
const prodPage = await owner.get("/app/produtos");
check(prodPage.body.includes("4<!-- --> em estoque") || prodPage.body.includes("4 em estoque"), "estoque baixou de 5 para 4");
const clientAfter = await owner.get(`/app/clientes/${joao}`);
check(clientAfter.body.includes("\\\"visitsCount\\\":1"), "visita registrada na ficha do cliente");

const cashPage = await owner.get("/app/caixa");
check(cashPage.body.includes("\\\"expectedCash\\\":14500"), "dinheiro esperado na gaveta: R$ 145,00");
r = await owner.action("/app/caixa", "addCashMovement", { type: "withdrawal", amountCents: 999999, reason: "Teste" });
check(r.result?.ok === false, "sangria maior que o dinheiro é recusada", r.result);
r = await owner.action("/app/caixa", "closeCash", { counted: { cash: 14500 }, notes: "" });
check(r.result?.ok && r.result.data.differenceCents === 0, "caixa fechado sem diferença", r.result);

r = await owner.action(`/app/comandas/${orderId}`, "cancelOrder", orderId, "Lançada errada");
check(r.result?.ok, "comanda fechada cancelada (estorno)", r.result);
const prodPage2 = await owner.get("/app/produtos");
check(prodPage2.body.includes("5<!-- --> em estoque") || prodPage2.body.includes("5 em estoque"), "estoque voltou para 5");

r = await owner.action("/app/comandas", "openOrder", { clientId: null });
check(r.result?.ok, "venda balcão aberta sem cliente", r.result);
r = await owner.action(`/app/comandas/${r.result?.data?.id}`, "closeOrder", { orderId: r.result?.data?.id, payments: [{ paymentMethodId: methods.cash, amountCents: 0 }] });
check(r.result?.ok === false, "não fecha comanda vazia / com caixa fechado", r.result);

// ------------------------------------------------------------------
section("6. Fila de chegada e notificações");
r = await owner.action("/app/fila", "addToQueue", { clientId: null, displayName: "Pedro", serviceIds: [barba], preferredStaffId: null });
check(r.result?.ok, "cliente sem cadastro entrou na fila", r.result);
const queuePage = await owner.get("/app/fila");
const queueId = queuePage.body.match(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"displayName\\":\\"Pedro\\"/)?.[1];
check(!!queueId && queuePage.body.includes("estimatedWaitMin"), "fila com tempo estimado", queueId);
r = await owner.action("/app/fila", "callFromQueue", queueId, ownerStaff);
check(r.result?.ok, "cliente chamado: atendimento começou na agenda", r.result);
const tv = await owner.get("/app/fila/painel");
check(tv.status === 200, "modo TV abre");

const notes = await owner.get("/app/notificacoes");
check(notes.status === 200 && notes.body.includes("Novo agendamento online"), "notificação de agendamento online recebida");

finish();
