// Cria uma barbearia pronta para testes (cadastro + configuração inicial completa).
import { Client, lastEmailLink, unique } from "./client.mjs";

export const PASSWORD = "Navalha2026";

export async function createBarbershop(label, { extraBarbers = ["Diego Santos"] } = {}) {
  const owner = new Client();
  const email = `dono.${label}.${unique}@barbearia.test`;
  const slug = `barbearia-${label}-${unique}`.toLowerCase();
  let r = await owner.action("/cadastro", "signUp", {
    fullName: `Dono ${label}`, organizationName: `Barbearia ${label}`, email, whatsapp: "(48) 99123-4567",
    password: PASSWORD, confirmPassword: PASSWORD, acceptTerms: true,
  });
  if (!r.result?.ok) throw new Error(`cadastro: ${JSON.stringify(r.result ?? r.raw).slice(0, 200)}`);
  const link = new URL(await lastEmailLink(owner, "/confirmar-email?token=", email));
  await owner.get(link.pathname + link.search);

  const OB = "/app/onboarding";
  r = await owner.action(OB, "saveBusinessStep", {
    name: `Barbearia ${label}`, whatsapp: "(48) 3333-4444", cep: "", street: "Rua das Flores", number: "10", district: "Centro",
    city: "Florianópolis", state: "SC", slug,
  });
  if (!r.result?.ok) throw new Error(`passo 1: ${JSON.stringify(r.result)}`);
  const week = [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
    weekday, open: weekday !== 0, intervals: [{ start: "08:00", end: "20:00" }],
  }));
  await owner.action(OB, "saveHoursStep", { days: week, operationMode: "both" });
  await owner.action(OB, "saveServicesStep", {
    services: [
      { name: "Corte masculino", category: "Cabelo", durationMin: 40, price: "45,00", enabled: true },
      { name: "Barba", category: "Barba", durationMin: 30, price: "35,00", enabled: true },
      { name: "Corte + Barba", category: "Combos", durationMin: 70, price: "75,00", enabled: true },
    ],
  });
  await owner.action(OB, "saveTeamStep", {
    ownerIsBarber: true, ownerCommission: 100,
    members: extraBarbers.map((n, i) => ({ fullName: n, email: "", commission: 50, color: ["#0F766E", "#1D4ED8"][i % 2] })),
  });
  const page5 = await owner.get(`${OB}?passo=5`);
  const methodIds = [...page5.body.matchAll(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"label\\":\\"(Pix|Dinheiro|Débito|Crédito à vista|Crédito parcelado)\\"/g)].map((m) => m[1]);
  await owner.action(OB, "savePaymentsStep", {
    methods: methodIds.map((id) => ({ id, feePercent: 0, isActive: true })),
    pixKeyType: "email", pixKey: "pix@barbearia.test", pixBeneficiaryName: `Barbearia ${label}`, pixCity: "Florianopolis",
  });
  await owner.action(OB, "completeOnboarding");

  // IDs de serviços e profissionais a partir da página pública.
  const pub = await owner.get(`/b/${slug}`);
  const services = Object.fromEntries(
    [...pub.body.matchAll(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"name\\":\\"([^\\"]+)\\",\\"description\\"/g)].map((m) => [m[2], m[1]]),
  );
  const staff = Object.fromEntries(
    [...pub.body.matchAll(/\\"id\\":\\"([0-9a-f-]{36})\\",\\"name\\":\\"([^\\"]+)\\",\\"photoUrl\\"/g)].map((m) => [m[2], m[1]]),
  );
  return { owner, email, slug, services, staff };
}

/** Próxima data (a partir de amanhã + offset) que não seja domingo. */
export function nextOpenDate(offset = 1) {
  let d = new Date(Date.now() + offset * 86_400_000);
  for (;;) {
    const iso = d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    if (new Date(`${iso}T12:00:00Z`).getUTCDay() !== 0) return iso;
    d = new Date(d.getTime() + 86_400_000);
  }
}
