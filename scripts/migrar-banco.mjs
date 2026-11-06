// Cria/atualiza as tabelas do banco (pasta ./drizzle). Seguro para rodar várias vezes.
// Uso: npm run db:migrate   (roda sozinho antes do `npm run dev` e no deploy da Vercel)
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {}
}

// DATABASE_URL_DIRETA (conexão direta, sem pool) é a melhor para migrações; se não houver, usa DATABASE_URL.
const rawUrl = process.env.DATABASE_URL_DIRETA || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
// O Neon entrega `&channel_binding=require`, que o driver não entende: removemos (a conexão segue criptografada).
const url = rawUrl?.replace(/([?&])channel_binding=[^&]*(&|$)/, (_m, sep, next) => (next ? sep : ""));
if (!url) {
  console.error(
    "DATABASE_URL não está configurada.\nCrie um banco Postgres (Neon ou Supabase) e coloque o endereço no arquivo .env.local (veja o README).",
  );
  process.exit(1);
}

const isLocalHost = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
const client = postgres(url, {
  max: 1,
  prepare: false,
  ssl: isLocalHost || /[?&]sslmode=disable/.test(url) ? undefined : "require",
  onnotice: () => {},
});

try {
  await migrate(drizzle({ client }), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  console.log("Banco de dados em dia.");
} catch (error) {
  const cause = error?.cause;
  console.error("Não foi possível atualizar o banco:", error?.message ?? error);
  if (cause) console.error("Motivo:", cause.message ?? cause, cause.code ? `(código ${cause.code})` : "");
  console.error(`Servidor: ${new URL(url).host} | usuário: ${new URL(url).username || "(vazio)"}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
