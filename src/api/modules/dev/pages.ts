import { desc } from "drizzle-orm";
import { getDb } from "@/api/db";
import { emailOutbox } from "@/api/db/schema";
import { ActionError } from "@/api/lib/actions";

/**
 * Caixa de e-mails de teste (/dev/emails). Só existe em desenvolvimento;
 * em produção, só com NAVALHA_EMAILS_DE_TESTE=1 (para rodar os testes contra o build local; nunca no ar).
 */
export async function listTestEmails() {
  if (process.env.NODE_ENV === "production" && process.env.NAVALHA_EMAILS_DE_TESTE !== "1") {
    throw new ActionError("Não encontrado.", undefined, 404);
  }
  const db = await getDb();
  return db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(50);
}
