import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { clients } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { getAgendaData } from "@/api/modules/scheduling/queries";
import { canSeeClientContact } from "@/shared/permissions";

/** Tela da agenda: dia ou semana, com colunas por profissional. `clientId` pré-preenche o novo agendamento. */
export async function getAgendaPage(input: { date: string; view: "dia" | "semana"; staffId?: string; clientId?: string }) {
  const ctx = await requireActionContext("agenda.view", { read: true });
  const data = await getAgendaData(ctx, { date: input.date, view: input.view, staffId: input.staffId });

  let prefillClient: { id: string; fullName: string; phoneWhatsapp: string | null; noShowCount: number } | null = null;
  if (input.clientId && /^[0-9a-f-]{36}$/i.test(input.clientId)) {
    const db = await getDb();
    const [c] = await db
      .select({ id: clients.id, fullName: clients.fullName, phoneWhatsapp: clients.phoneWhatsapp, noShowCount: clients.noShowCount })
      .from(clients)
      .where(and(eq(clients.id, input.clientId), eq(clients.organizationId, ctx.organization.id), isNull(clients.deletedAt)));
    if (c) prefillClient = { ...c, phoneWhatsapp: canSeeClientContact(ctx.role, ctx.settings) ? c.phoneWhatsapp : null };
  }
  return { ...data, prefillClient };
}
