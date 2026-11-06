// Confirma o e-mail de uma conta existente (para poder entrar), sem depender do envio de e-mail.
// Uso: node scripts/confirmar-email.mjs email@exemplo.com
// Serve enquanto não houver provedor de e-mail em produção. Usa o banco de DATABASE_URL (arquivo .env.local).
import postgres from "postgres";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {}
}

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!email.includes("@")) {
  console.error("Informe o e-mail da conta: node scripts/confirmar-email.mjs email@exemplo.com");
  process.exit(1);
}
const rawUrl = process.env.DATABASE_URL_DIRETA || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const url = rawUrl?.replace(/([?&])channel_binding=[^&]*(&|$)/, (_m, sep, next) => (next ? sep : ""));
if (!url) {
  console.error("DATABASE_URL não está configurada (arquivo .env.local). Veja o README.");
  process.exit(1);
}

const isLocalHost = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
const sql = postgres(url, { max: 1, prepare: false, ssl: isLocalHost || /[?&]sslmode=disable/.test(url) ? undefined : "require" });
try {
  const rows = await sql`update users set email_verified_at = coalesce(email_verified_at, now()) where email = ${email} returning id`;
  if (!rows.length) {
    console.error(`Nenhuma conta com o e-mail ${email}. A pessoa precisa se cadastrar em /cadastro primeiro.`);
    process.exitCode = 1;
  } else {
    console.log(`Pronto! O e-mail ${email} está confirmado e já pode entrar em /entrar.`);
  }
} finally {
  await sql.end();
}
