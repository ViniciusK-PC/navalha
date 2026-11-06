import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/api/db/schema";

/**
 * Banco de dados: Postgres de verdade (Neon, Supabase…), sempre via DATABASE_URL.
 * Não existe banco local embutido. As tabelas são criadas/atualizadas pelo comando `npm run db:migrate`
 * (que roda sozinho antes do `npm run dev` e no deploy da Vercel) — nunca durante o uso do sistema.
 *
 * Variáveis opcionais:
 * - DATABASE_POOL_MAX: máximo de conexões por instância (padrão 10; 3 na Vercel).
 *   Com 1, consultas feitas fora de uma transação esperam a transação terminar.
 */

/**
 * O Neon costuma entregar o endereço com `&channel_binding=require`, que o driver (postgres-js) não entende
 * e repassaria ao servidor como parâmetro inválido. A conexão continua criptografada (sslmode=require).
 */
function withoutChannelBinding(url: string): string {
  return url.replace(/([?&])channel_binding=[^&]*(&|$)/, (_match, separator: string, next: string) => (next ? separator : ""));
}

function connect() {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error(
      "DATABASE_URL não está configurada. Crie um banco Postgres (Neon ou Supabase) e coloque o endereço no arquivo .env.local — veja o README.",
    );
  }
  const url = withoutChannelBinding(rawUrl);
  const isLocalHost = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
  const client = postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX) || (process.env.VERCEL ? 3 : 10),
    // Compatível com pools de conexão em modo "transaction" (Neon/Supabase pooler).
    prepare: false,
    // Bancos na nuvem (Neon, Supabase) exigem conexão criptografada; o driver não lê o sslmode do endereço.
    ssl: isLocalHost || /[?&]sslmode=disable/.test(url) ? undefined : "require",
    idle_timeout: 20,
    connect_timeout: 15,
  });
  const db = drizzle({ client, schema, casing: "snake_case" });

  // O Drizzle converte datas das colunas em texto, mas deixa passar uma data solta dentro de
  // sql`…${data}…`, e o driver não sabe enviá-la. Aqui ela vira texto ISO (instante exato).
  // Precisa vir depois do drizzle(), que registra seus próprios conversores para esses tipos.
  const dateToIso = (value: unknown) => (value instanceof Date ? value.toISOString() : value);
  for (const oid of [1082, 1114, 1184]) client.options.serializers[oid] = dateToIso;

  return db;
}

export type Db = ReturnType<typeof connect>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Conexão criada só no primeiro uso (nunca durante o build) e reaproveitada no processo,
// inclusive entre recargas de módulo do Next em desenvolvimento.
const globalForDb = globalThis as unknown as { __navalhaDb?: Db };

export async function getDb(): Promise<Db> {
  globalForDb.__navalhaDb ??= connect();
  return globalForDb.__navalhaDb;
}

/**
 * Para colunas de data lidas por sql`…` (sem tipo da coluna), o driver devolve texto.
 * Uso: sql<Date>`max(…)`.mapWith(asDate)
 */
export function asDate(value: unknown): Date | null {
  return value == null ? null : new Date(value as string | number | Date);
}

/** Linhas de um db.execute(sql`…`). */
export function rowsOf<T>(result: unknown): T[] {
  return Array.from(result as Iterable<T>);
}

export { schema };
