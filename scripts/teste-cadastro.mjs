// Teste rápido: cadastro → e-mail de confirmação → login automático.
import { check, Client, finish, lastEmailLink, section, unique } from "./lib/client.mjs";

const owner = new Client();
const email = `dono.${unique}@barbearia.test`;

section("Cadastro");
const signUp = await owner.action("/cadastro", "signUp", {
  fullName: "Ricardo Teste",
  organizationName: `Barbearia Teste ${unique}`,
  email,
  whatsapp: "(48) 99123-4567",
  password: "Navalha2026",
  confirmPassword: "Navalha2026",
  acceptTerms: true,
});
check(signUp.result?.ok === true, "conta criada", signUp.result ?? signUp.raw);

const login = await owner.action("/entrar", "signIn", { email, password: "Navalha2026" });
check(login.result?.error === "Confirme seu e-mail antes de entrar.", "login bloqueado antes de confirmar", login.result);

const link = await lastEmailLink(owner, "/confirmar-email?token=");
const confirm = await owner.get(new URL(link).pathname + new URL(link).search);
check(confirm.status === 307 && confirm.location?.endsWith("/app"), "link de confirmação leva ao painel", confirm);
check(owner.cookies.has("navalha_session"), "sessão criada após confirmar");

const app = await owner.get("/app");
check(app.location?.endsWith("/app/onboarding"), "painel manda para a configuração inicial", app.location);

finish();
