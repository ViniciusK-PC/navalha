// Torna uma conta existente administradora da plataforma (acesso a /plataforma) e confirma o e-mail dela.
// Uso: node scripts/admin-plataforma.mjs email@exemplo.com
// Usa o banco configurado em DATABASE_URL (arquivo .env.local).
import postgres from "postgres";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {}
}

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!email.includes("@")) {
  console.error("Informe o e-mail da conta: node scripts/admin-plataforma.mjs email@exemplo.com");
  process.exit(1);
}
const rawUrl = process.env.DATABASE_URL_DIRETA || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
// O Neon entrega `&channel_binding=require`, que o driver não entende: removemos (a conexão segue criptografada).
const url = rawUrl?.replace(/([?&])channel_binding=[^&]*(&|$)/, (_m, sep, next) => (next ? sep : ""));
if (!url) {
  console.error("DATABASE_URL não está configurada (arquivo .env.local). Veja o README.");
  process.exit(1);
}

const isLocalHost = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
const sql = postgres(url, { max: 1, prepare: false, ssl: isLocalHost || /[?&]sslmode=disable/.test(url) ? undefined : "require" });
try {
  const found = await sql`select id from users where email = ${email}`;
  if (!found.length) {
    console.error(`Nenhuma conta com o e-mail ${email}. Crie a conta em /cadastro primeiro.`);
    process.exitCode = 1;
  } else {
    await sql`insert into platform_admins (user_id) values (${found[0].id}) on conflict do nothing`;
    // Enquanto não há provedor de e-mail, o administrador também fica com o e-mail confirmado para poder entrar.
    await sql`update users set email_verified_at = now() where id = ${found[0].id} and email_verified_at is null`;
    console.log(`Pronto! ${email} agora acessa o painel da plataforma em /plataforma (e-mail já confirmado).`);
  }
} finally {
  await sql.end();
}
