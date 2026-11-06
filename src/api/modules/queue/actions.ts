import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { clients, services, staffMembers, walkInQueue } from "@/api/db/schema";
import { can } from "@/shared/permissions";
import { createAppointmentTx } from "@/api/modules/scheduling/server";
import { walkInClient } from "@/api/modules/queue/server";


const addSchema = z.object({
  clientId: z.string().uuid().nullable(),
  displayName: z.string().trim().max(60),
  serviceIds: z.array(z.string().uuid()).max(5),
  preferredStaffId: z.string().uuid().nullable(),
});

export async function addToQueue(input: z.input<typeof addSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("queue.manage");
    const data = parseInput(addSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    await db.transaction(async (tx) => {
      let name = data.displayName;
      if (data.clientId) {
        const [c] = await tx.select().from(clients).where(and(eq(clients.id, data.clientId), eq(clients.organizationId, orgId), isNull(clients.deletedAt)));
        if (!c) throw new ActionError("Cliente não encontrado.");
        name = name || c.fullName;
      }
      if (name.length < 2) throw new ActionError("Informe o nome de quem chegou.", { displayName: "Informe o nome." });
      if (data.serviceIds.length) {
        const ok = await tx.select({ id: services.id }).from(services).where(and(eq(services.organizationId, orgId), inArray(services.id, data.serviceIds)));
        if (ok.length !== data.serviceIds.length) throw new ActionError("Serviço inválido.");
      }
      if (data.preferredStaffId) {
        const [s] = await tx.select({ id: staffMembers.id }).from(staffMembers).where(and(eq(staffMembers.id, data.preferredStaffId), eq(staffMembers.organizationId, orgId)));
        if (!s) throw new ActionError("Barbeiro inválido.");
      }
      const [{ max }] = await tx
        .select({ max: sql<number>`coalesce(max(${walkInQueue.position}), 0)::int` })
        .from(walkInQueue)
        .where(and(eq(walkInQueue.organizationId, orgId), eq(walkInQueue.status, "waiting")));
      await tx.insert(walkInQueue).values({
        organizationId: orgId,
        clientId: data.clientId,
        displayName: name,
        serviceIds: data.serviceIds,
        preferredStaffId: data.preferredStaffId,
        position: Number(max) + 1,
      });
    });
    return undefined;
  }, "Adicionado à fila.");
}

export async function moveInQueue(id: string, direction: "up" | "down"): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("queue.manage");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const list = await tx
        .select({ id: walkInQueue.id })
        .from(walkInQueue)
        .where(and(eq(walkInQueue.organizationId, ctx.organization.id), eq(walkInQueue.status, "waiting")))
        .orderBy(asc(walkInQueue.position), asc(walkInQueue.arrivedAt));
      const i = list.findIndex((x) => x.id === id);
      const j = direction === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      for (const [k, row] of list.entries()) await tx.update(walkInQueue).set({ position: k + 1 }).where(eq(walkInQueue.id, row.id));
    });
    return undefined;
  });
}

export async function removeFromQueue(id: string, reason: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("queue.manage");
    const db = await getDb();
    await db
      .update(walkInQueue)
      .set({ status: "removed", removeReason: reason || "Desistiu" })
      .where(and(eq(walkInQueue.id, id), eq(walkInQueue.organizationId, ctx.organization.id)));
    return undefined;
  }, "Removido da fila.");
}

/** Chama o cliente: cria o atendimento começando agora com o barbeiro escolhido. */
export async function callFromQueue(id: string, staffMemberId: string): Promise<ActionResult<{ appointmentId: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("queue.view");
    if (!can(ctx.role, "queue.manage") && ctx.staffMember?.id !== staffMemberId) {
      throw new ActionError("Você só pode chamar clientes para você mesmo.");
    }
    const orgId = ctx.organization.id;
    const db = await getDb();
    const appointmentId = await db.transaction(async (tx) => {
      const [entry] = await tx.select().from(walkInQueue).where(and(eq(walkInQueue.id, id), eq(walkInQueue.organizationId, orgId)));
      if (!entry || entry.status !== "waiting") throw new ActionError("Este cliente não está mais na fila.");
      const clientId = entry.clientId ?? (await walkInClient(tx, orgId));
      let serviceIds = entry.serviceIds;
      if (!serviceIds.length) {
        const [first] = await tx
          .select({ id: services.id })
          .from(services)
          .where(and(eq(services.organizationId, orgId), eq(services.isActive, true), isNull(services.deletedAt)))
          .orderBy(asc(services.sortOrder))
          .limit(1);
        if (!first) throw new ActionError("Cadastre pelo menos um serviço.");
        serviceIds = [first.id];
      }
      const now = new Date();
      now.setSeconds(0, 0);
      const appt = await createAppointmentTx(tx, {
        organizationId: orgId,
        clientId,
        staffMemberId,
        startsAt: now,
        serviceIds,
        source: "walk_in",
        status: "in_progress",
        notes: entry.clientId ? null : `Fila: ${entry.displayName}`,
        createdBy: ctx.user.id,
        actorType: "staff",
      });
      await tx
        .update(walkInQueue)
        .set({ status: "called", calledAt: new Date(), calledStaffId: staffMemberId, appointmentId: appt.id })
        .where(eq(walkInQueue.id, entry.id));
      return appt.id;
    });
    return { appointmentId };
  }, "Cliente chamado. Bom atendimento!");
}
