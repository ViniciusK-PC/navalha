import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { services, staffMembers } from "@/api/db/schema";
import { requireActionContext } from "@/api/lib/auth/context";
import { getBaseUrl } from "@/api/lib/url";
import { listMessageLogs, listTemplates, reminderQueue, SEGMENTS } from "@/api/modules/communication/queries";
import { canSeeClientContact } from "@/shared/permissions";

/** Tela de comunicação: lembretes, modelos, histórico e dados para montar campanhas. */
export async function getCommunicationPage() {
  const ctx = await requireActionContext("communication.send", { read: true });
  const orgId = ctx.organization.id;
  const db = await getDb();
  const contact = canSeeClientContact(ctx.role, ctx.settings);
  const canCampaign = ctx.role !== "barber" && contact;
  const [reminders, templates, logs, staff, svc] = await Promise.all([
    contact ? reminderQueue(ctx, await getBaseUrl()) : Promise.resolve({ today: [], tomorrow: [] }),
    listTemplates(orgId),
    canCampaign ? listMessageLogs(orgId) : Promise.resolve([]),
    db
      .select({ id: staffMembers.id, fullName: staffMembers.fullName })
      .from(staffMembers)
      .where(and(eq(staffMembers.organizationId, orgId), eq(staffMembers.isBarber, true), isNull(staffMembers.deletedAt)))
      .orderBy(asc(staffMembers.sortOrder)),
    db
      .select({ id: services.id, name: services.name })
      .from(services)
      .where(and(eq(services.organizationId, orgId), isNull(services.deletedAt)))
      .orderBy(asc(services.sortOrder)),
  ]);

  return {
    reminders,
    templates,
    logs: logs.map((l) => ({
      id: l.log.id,
      createdAt: l.log.createdAt,
      clientName: l.clientName,
      templateName: l.templateName,
      sentByName: l.sentByName,
      toAddress: l.log.toAddress,
      status: l.log.status,
    })),
    segments: SEGMENTS,
    staff,
    services: svc,
    canCampaign,
  };
}
