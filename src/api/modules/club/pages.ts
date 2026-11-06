import { and, eq } from "drizzle-orm";
import { getDb } from "@/api/db";
import { messageTemplates } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { getClubData } from "@/api/modules/club/queries";

/** Tela do clube de assinatura: planos, assinantes, cobranças e o modelo de mensagem de cobrança. */
export async function getClubPage() {
  const ctx = await requireActionContext("club.view", { read: true });
  const db = await getDb();
  const [data, [template]] = await Promise.all([
    getClubData(ctx),
    db
      .select({ body: messageTemplates.body })
      .from(messageTemplates)
      .where(and(eq(messageTemplates.organizationId, ctx.organization.id), eq(messageTemplates.key, "club_charge"), eq(messageTemplates.isActive, true))),
  ]);
  return { data, chargeTemplate: template?.body ?? null };
}
