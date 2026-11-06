// Teste de ponta a ponta da Fase 1 (fundação). Rode com o servidor ligado: node scripts/teste-fase-1.mjs
import { check, Client, finish, lastEmailLink, section, unique } from "./lib/client.mjs";

const PASSWORD = "Navalha2026";

async function newOwner(label) {
  const c = new Client();
  const email = `dono.${label}.${unique}@barbearia.test`;
  const r = await c.action("/cadastro", "signUp", {
    fullName: `Dono ${label}`,
    organizationName: `Barbearia ${label} ${unique}`,
    email,
    whatsapp: "(48) 99123-4567",
    password: PASSWORD,
    confirmPassword: PASSWORD,
    acceptTerms: true,
  });
  if (!r.result?.ok) throw new Error(`cadastro falhou: ${JSON.stringify(r.result ?? r.raw).slice(0, 300)}`);
  const link = new URL(await lastEmailLink(c, "/confirmar-email?token="));
  await c.get(link.pathname + link.search);
  return { client: c, email };
}

// ------------------------------------------------------------------
section("1. Cadastro e confirmação");
const { client: owner } = await newOwner("A");
check(owner.cookies.has("navalha_session"), "dono logado após confirmar o e-mail");

const weak = await new Client().action("/cadastro", "signUp", {
  fullName: "X", organizationName: "Y", email: "invalido", whatsapp: "123", password: "abc", confirmPassword: "abd", acceptTerms: false,
});
check(
  weak.result?.ok === false && weak.result.fieldErrors?.email && weak.result.fieldErrors?.whatsapp && weak.result.fieldErrors?.password,
  "servidor valida e-mail, WhatsApp e senha em pt-BR",
  weak.result,
);

// ------------------------------------------------------------------
section("2. Configuração inicial");
const OB = "/app/onboarding";
let r = await owner.action(OB, "saveBusinessStep", {
  name: `Barbearia A ${unique}`, whatsapp: "(48) 3333-4444", cep: "88010-000", street: "Rua Felipe Schmidt", number: "100",
  district: "Centro", city: "Florianópolis", state: "SC", slug: `barbearia-a-${unique}`,
});
check(r.result?.ok, "passo 1 — dados da barbearia", r.result);

const week = [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
  weekday,
  open: weekday >= 2,
  intervals: weekday === 6 ? [{ start: "08:00", end: "18:00" }] : [{ start: "09:00", end: "12:00" }, { start: "13:00", end: "20:00" }],
}));
r = await owner.action(OB, "saveHoursStep", { days: week, operationMode: "both" });
check(r.result?.ok, "passo 2 — horário de funcionamento", r.result);

const badWeek = week.map((d) => (d.weekday === 2 ? { ...d, intervals: [{ start: "10:00", end: "09:00" }] } : d));
r = await owner.action(OB, "saveHoursStep", { days: badWeek, operationMode: "both" });
check(r.result?.ok === false, "horário inválido é recusado", r.result);

r = await owner.action(OB, "saveServicesStep", {
  services: [
    { name: "Corte masculino", category: "Cabelo", durationMin: 40, price: "45,00", enabled: true },
    { name: "Barba", category: "Barba", durationMin: 30, price: "35,00", enabled: true },
    { name: "Platinado", category: "Química e coloração", durationMin: 120, price: "160,00", enabled: false },
  ],
});
check(r.result?.ok, "passo 3 — serviços sugeridos", r.result);

r = await owner.action(OB, "saveTeamStep", {
  ownerIsBarber: true,
  ownerCommission: 100,
  members: [{ fullName: "Diego Santos", email: `diego.${unique}@barbearia.test`, commission: 50, color: "#0F766E" }],
});
check(r.result?.ok && r.result.data?.invited === 1, "passo 4 — equipe com convite por e-mail", r.result);

const page5 = await owner.get(`${OB}?passo=5`);
const methodIds = [...page5.body.matchAll(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"label\\":\\"(Pix|Dinheiro|Débito|Crédito à vista|Crédito parcelado)\\"/g)].map((m) => m[1]);
r = await owner.action(OB, "savePaymentsStep", {
  methods: methodIds.map((id) => ({ id, feePercent: 2.5, isActive: true })),
  pixKeyType: "email", pixKey: "pix@barbearia.test", pixBeneficiaryName: "Barbearia A", pixCity: "Florianopolis",
});
check(r.result?.ok && methodIds.length === 5, "passo 5 — formas de pagamento e Pix", { methodIds, result: r.result });

r = await owner.action(OB, "completeOnboarding");
check(r.redirect?.includes("/app"), "passo 6 — concluir e ir para o painel", r.redirect ?? r.raw);

const home = await owner.get("/app");
check(home.status === 200 && home.body.includes("Cadastrar serviços e preços"), "Início mostra os primeiros passos", home.status);

// ------------------------------------------------------------------
section("3. Serviços");
const servicesPage = await owner.get("/app/servicos");
check(servicesPage.body.includes("Corte masculino") && servicesPage.body.includes("Barba"), "serviços do onboarding aparecem");
check(!servicesPage.body.includes("Platinado"), "serviço desmarcado não foi criado");

r = await owner.action("/app/servicos", "saveService", {
  name: "Corte + Barba", categoryId: "", description: "Combo completo", durationMin: 70, price: "75,00", priceFrom: false,
  commissionPercent: "", onlineBooking: true, isActive: true, imageUrl: null, staff: [],
});
check(r.result?.ok, "novo serviço cadastrado", r.result);
const comboId = r.result?.data?.id;

r = await owner.action("/app/servicos", "saveService", {
  name: "", categoryId: "", description: "", durationMin: 2, price: "", priceFrom: false, commissionPercent: "",
  onlineBooking: true, isActive: true, imageUrl: null, staff: [],
});
check(r.result?.ok === false && r.result.fieldErrors?.name && r.result.fieldErrors?.durationMin, "formulário de serviço valida campos", r.result);

const searched = await owner.get("/app/servicos?q=combo");
check(searched.body.includes("Corte + Barba") && !searched.body.includes(">Barba<"), "busca sem acento encontra o serviço");

r = await owner.action("/app/servicos", "setServiceActive", comboId, false);
check(r.result?.ok, "desativar serviço", r.result);
r = await owner.action("/app/servicos", "deleteService", comboId);
check(r.result?.ok && r.result.data?.deactivated === false, "excluir serviço sem uso", r.result);

r = await owner.action("/app/servicos", "saveCategory", { name: "Tratamentos especiais" });
check(r.result?.ok, "nova categoria", r.result);

// ------------------------------------------------------------------
section("4. Equipe e convites");
const team = await owner.get("/app/equipe");
check(team.body.includes("Diego Santos") && team.body.includes("Convite pendente"), "barbeiro do onboarding com convite pendente");
const diegoId = team.body.match(/\/app\/equipe\/([0-9a-f-]{36})/g)?.map((x) => x.split("/").pop()).find(Boolean);

r = await owner.action("/app/equipe", "saveStaff", {
  fullName: "Larissa Mendes", nickname: "", email: `larissa.${unique}@barbearia.test`, phone: "(48) 99888-7766",
  roleTitle: "Recepcionista", isBarber: false, calendarColor: "#1D4ED8", commissionServicePercent: 0, commissionProductPercent: 0,
  subscriptionCommission: "", acceptsOnlineBooking: false, bio: "", specialties: "", photoUrl: null,
  sendInvite: true, inviteRole: "receptionist",
});
check(r.result?.ok && r.result.data?.inviteLink?.includes("/convite/"), "recepcionista cadastrada com link de convite", r.result);
const larissaLink = r.result?.data?.inviteLink;

// Barbeiro aceita o convite criando a senha
const diegoInvite = new URL(await lastEmailLink(owner, "/convite/", `diego.${unique}@barbearia.test`));
const diego = new Client();
const invitePage = await diego.get(diegoInvite.pathname);
const isDiegoInvite = invitePage.body.includes("como <!-- -->Barbeiro") || invitePage.body.includes("Barbeiro");
const diegoToken = diegoInvite.pathname.split("/").pop();
r = await diego.action(diegoInvite.pathname, "acceptInvitationWithNewAccount", {
  token: diegoToken, fullName: "Diego Santos", password: PASSWORD, confirmPassword: PASSWORD,
});
check(r.redirect?.includes("/app") && isDiegoInvite, "barbeiro aceitou o convite e entrou", r.raw?.slice(0, 200));
const reuse = await new Client().get(diegoInvite.pathname);
check(reuse.body.includes("Convite inválido ou expirado"), "o mesmo convite não pode ser usado de novo");

const diegoHome = await diego.get("/app");
check(diegoHome.status === 200, "barbeiro acessa o Início");
const diegoTeam = await diego.get("/app/equipe");
// O redirecionamento pode vir como 307 ou embutido na resposta (quando a página já começou a ser enviada).
const blocked =
  (diegoTeam.status === 307 && diegoTeam.location?.includes("erro=permissao")) ||
  (diegoTeam.body.includes("erro=permissao") && !diegoTeam.body.includes("Larissa Mendes"));
check(blocked, "barbeiro não acessa a Equipe", { status: diegoTeam.status, location: diegoTeam.location });
r = await diego.action("/app/servicos", "saveCategory", { name: "Hack" });
check(r.result?.ok === false, "barbeiro não altera serviços (bloqueado no servidor)", r.result);

// Recepcionista aceita pelo link copiado
const lari = new Client();
const lariPath = new URL(larissaLink).pathname;
r = await lari.action(lariPath, "acceptInvitationWithNewAccount", {
  token: lariPath.split("/").pop(), fullName: "Larissa Mendes", password: PASSWORD, confirmPassword: PASSWORD,
});
check(r.redirect?.includes("/app"), "recepcionista aceitou pelo link copiado", r.raw?.slice(0, 200));
const lariTeam = await lari.get("/app/equipe");
check(lariTeam.status === 200, "recepção vê a equipe");
r = await lari.action("/app/equipe", "setStaffActive", diegoId ?? "00000000-0000-0000-0000-000000000000", false);
check(r.result?.ok === false, "recepção não desativa profissionais", r.result);

// Jornada, ausência e serviços do barbeiro
if (diegoId) {
  r = await owner.action(`/app/equipe/${diegoId}`, "saveWorkingHours", { staffMemberId: diegoId, days: week });
  check(r.result?.ok, "jornada do barbeiro salva", r.result);
  r = await owner.action(`/app/equipe/${diegoId}`, "addTimeOff", {
    staffMemberId: diegoId, startDate: "2030-01-10", endDate: "2030-01-20", startTime: "", endTime: "", allDay: true,
    reason: "vacation", note: "Férias",
  });
  check(r.result?.ok, "férias registradas", r.result);
  r = await owner.action(`/app/equipe/${diegoId}`, "addTimeOff", {
    staffMemberId: diegoId, startDate: "2030-01-10", endDate: "2030-01-09", startTime: "", endTime: "", allDay: true,
    reason: "vacation", note: "",
  });
  check(r.result?.ok === false, "ausência com fim antes do início é recusada", r.result);
  const detail = await owner.get(`/app/equipe/${diegoId}`);
  check(detail.status === 200 && detail.body.includes("Férias"), "página do profissional mostra a ausência");
}

// ------------------------------------------------------------------
section("5. Isolamento entre barbearias");
const { client: other } = await newOwner("B");
r = await other.action("/app/onboarding", "skipStep", 3);
const foreign = await other.action("/app/equipe", "setStaffActive", diegoId, false);
check(foreign.result?.ok === false, "outra barbearia não mexe na equipe da primeira", foreign.result);
const foreignPage = await other.get(`/app/equipe/${diegoId}`);
check(foreignPage.status !== 200 || !foreignPage.body.includes("Diego Santos"), "outra barbearia não vê o profissional", foreignPage.status);

// ------------------------------------------------------------------
section("6. Senha");
const anon = new Client();
r = await anon.action("/entrar", "signIn", { email: `dono.a.${unique}@barbearia.test`, password: "errada123" });
check(r.result?.error === "E-mail ou senha incorretos.", "senha errada mostra mensagem em pt-BR", r.result);
r = await anon.action("/recuperar-senha", "requestPasswordReset", { email: `dono.a.${unique}@barbearia.test` });
check(r.result?.ok, "pedido de nova senha", r.result);
const reset = new URL(await lastEmailLink(anon, "/redefinir-senha?token="));
r = await anon.action("/redefinir-senha", "resetPassword", {
  token: reset.searchParams.get("token"), password: "NovaSenha2026", confirmPassword: "NovaSenha2026",
});
check(r.result?.ok, "senha redefinida pelo link", r.result);
r = await anon.action("/entrar", "signIn", { email: `dono.a.${unique}@barbearia.test`, password: "NovaSenha2026" });
check(r.redirect?.includes("/app"), "login com a nova senha", r.result ?? r.raw?.slice(0, 200));

finish();
