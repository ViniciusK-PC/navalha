import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { appointments, clients, messageLogs, messageTemplates } from "@/api/db/schema";
import { canSeeClientContact } from "@/shared/permissions";
import { getBaseUrl } from "@/api/lib/url";
import { zRequiredText } from "@/shared/validators";
import { campaignRecipients, SEGMENTS, type Segment } from "@/api/modules/communication/queries";

const templateSchema = z.object({
  id: z.string().uuid().optional(),
  name: zRequiredText(60),
  category: z.string().min(1).max(30),
  body: zRequiredText(1000),
  isActive: z.boolean(),
});

export async function saveTemplate(input: z.input<typeof templateSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("communication.manage");
    const data = parseInput(templateSchema, input);
    const db = await getDb();
    if (data.id) {
      const [u] = await db
        .update(messageTemplates)
        .set({ name: data.name, category: data.category, body: data.body, isActive: data.isActive })
        .where(and(eq(messageTemplates.id, data.id), eq(messageTemplates.organizationId, ctx.organization.id)))
        .returning({ id: messageTemplates.id });
      if (!u) throw new ActionError("Modelo não encontrado.");
    } else {
      await db.insert(messageTemplates).values({
        organizationId: ctx.organization.id,
        key: `custom_${Date.now().toString(36)}`,
        name: data.name,
        category: data.category,
        body: data.body,
        isActive: data.isActive,
      });
    }
    return undefined;
  }, input.id ? "Modelo salvo." : "Modelo criado.");
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("communication.manage");
    const db = await getDb();
    const [t] = await db.select().from(messageTemplates).where(and(eq(messageTemplates.id, id), eq(messageTemplates.organizationId, ctx.organization.id)));
    if (!t) throw new ActionError("Modelo não encontrado.");
    if (t.isDefault) throw new ActionError("Modelos padrão não podem ser excluídos, apenas desativados.");
    await db.delete(messageTemplates).where(eq(messageTemplates.id, id));
    return undefined;
  }, "Modelo excluído.");
}

/** Registra que a mensagem foi aberta no WhatsApp (e marca o lembrete do agendamento, se houver). */
export async function logMessage(input: { clientId: string; templateId: string | null; body: string; appointmentId?: string }): Promise<void> {
  const ctx = await requireActionContext("communication.send");
  const db = await getDb();
  const [client] = await db
    .select({ id: clients.id, phone: clients.phoneWhatsapp })
    .from(clients)
    .where(and(eq(clients.id, input.clientId), eq(clients.organizationId, ctx.organization.id)));
  if (!client) return;
  await db.insert(messageLogs).values({
    organizationId: ctx.organization.id,
    templateId: input.templateId,
    clientId: client.id,
    toAddress: client.phone,
    body: input.body.slice(0, 2000),
    status: "link_opened",
    sentBy: ctx.user.id,
  });
  if (input.appointmentId) {
    await db
      .update(appointments)
      .set({ reminderSentAt: new Date() })
      .where(and(eq(appointments.id, input.appointmentId), eq(appointments.organizationId, ctx.organization.id)));
  }
}

export async function loadCampaign(input: { segment: string; staffId?: string; serviceId?: string; templateId: string }) {
  const ctx = await requireActionContext("communication.send", { read: true });
  if (ctx.role === "barber") throw new Error("Campanhas são feitas pela recepção ou administração.");
  if (!(input.segment in SEGMENTS)) return [];
  if (!canSeeClientContact(ctx.role, ctx.settings)) return [];
  return campaignRecipients(ctx, { ...input, segment: input.segment as Segment }, await getBaseUrl());
}
