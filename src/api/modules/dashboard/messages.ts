import "server-only";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { messageTemplates } from "@/api/db/schema";
import { fillTemplate } from "@/shared/whatsapp";
import type { QueueItem } from "@/api/modules/communication/queries";

/** Monta mensagens prontas (radar de retorno, aniversário…) a partir de um modelo. */
export async function messagesFor(
  ctx: AppContext,
  baseUrl: string,
  templateKey: string,
  people: { id: string; fullName: string; phone: string; lastVisitAt?: Date | null }[],
): Promise<QueueItem[]> {
  if (!people.length) return [];
  const db = await getDb();
  const [t] = await db
    .select()
    .from(messageTemplates)
    .where(and(eq(messageTemplates.organizationId, ctx.organization.id), eq(messageTemplates.key, templateKey)));
  if (!t) return [];
  return people.map((p) => ({
    key: p.id,
    clientId: p.id,
    clientName: p.fullName,
    phone: p.phone,
    templateId: t.id,
    text: fillTemplate(t.body, {
      primeiro_nome: p.fullName.split(" ")[0],
      nome: p.fullName,
      barbearia: ctx.organization.name,
      link_agendamento: `${baseUrl}/b/${ctx.organization.slug}`,
      dias_desde_ultima_visita: p.lastVisitAt ? Math.floor((Date.now() - p.lastVisitAt.getTime()) / 86_400_000) : "",
    }),
  }));
}
