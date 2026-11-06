import "server-only";
import { eq, lt, sql } from "drizzle-orm";
import { getDb } from "@/api/db";
import { rateLimits } from "@/api/db/schema";

/**
 * Limite de tentativas (login, cadastro, agendamento público…).
 * Os contadores ficam no Postgres, porque na Vercel cada requisição pode cair numa instância diferente.
 * Retorna true se a tentativa é permitida.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  try {
    const db = await getDb();
    const resetAt = new Date(Date.now() + windowMs);
    const [row] = await db
      .insert(rateLimits)
      .values({ key, count: 1, resetAt })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          count: sql`case when ${rateLimits.resetAt} < now() then 1 else ${rateLimits.count} + 1 end`,
          resetAt: sql`case when ${rateLimits.resetAt} < now() then ${resetAt.toISOString()}::timestamptz else ${rateLimits.resetAt} end`,
        },
      })
      .returning({ count: rateLimits.count });
    return row.count <= limit;
  } catch (error) {
    // Se o contador falhar, não impedimos a pessoa de usar o sistema.
    console.error("[rate-limit]", error);
    return true;
  }
}

export async function resetRateLimit(key: string): Promise<void> {
  const db = await getDb();
  await db.delete(rateLimits).where(eq(rateLimits.key, key));
}

/** Apaga contadores vencidos (chamado pela rotina diária). */
export async function purgeExpiredRateLimits(): Promise<void> {
  const db = await getDb();
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, new Date()));
}
