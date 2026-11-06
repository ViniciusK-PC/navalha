import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import {
  appointmentServices,
  orderItems,
  serviceCategories,
  services,
  staffMembers,
  staffServices,
  subscriptionPlanServices,
} from "@/api/db/schema";
import { parseCurrencyToCents } from "@/shared/format";
import { saveUpload } from "@/api/lib/uploads";
import { categorySchema, serviceSchema, type CategoryInput, type ServiceInput } from "@/shared/schemas/services";

export async function saveService(input: ServiceInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("services.manage");
    const data = parseInput(serviceSchema, input);
    const orgId = ctx.organization.id;
    const priceCents = parseCurrencyToCents(data.price);
    if (priceCents <= 0) throw new ActionError("Informe o preço.", { price: "Informe um preço maior que zero." });

    const db = await getDb();
    const id = await db.transaction(async (tx) => {
      if (data.categoryId) {
        const [cat] = await tx
          .select({ id: serviceCategories.id })
          .from(serviceCategories)
          .where(and(eq(serviceCategories.id, data.categoryId), eq(serviceCategories.organizationId, orgId)));
        if (!cat) throw new ActionError("Categoria inválida.");
      }

      const values = {
        name: data.name,
        categoryId: data.categoryId || null,
        description: data.description || null,
        durationMin: data.durationMin,
        priceCents,
        priceFrom: data.priceFrom,
        commissionPercent: data.commissionPercent === "" || data.commissionPercent === undefined ? null : data.commissionPercent,
        onlineBooking: data.onlineBooking,
        isActive: data.isActive,
        imageUrl: data.imageUrl,
      };

      let serviceId: string;
      if (data.id) {
        const [updated] = await tx
          .update(services)
          .set(values)
          .where(and(eq(services.id, data.id), eq(services.organizationId, orgId), isNull(services.deletedAt)))
          .returning({ id: services.id });
        if (!updated) throw new ActionError("Serviço não encontrado.");
        serviceId = updated.id;
      } else {
        const [{ maxOrder }] = await tx
          .select({ maxOrder: sql<number>`coalesce(max(${services.sortOrder}), 0)` })
          .from(services)
          .where(eq(services.organizationId, orgId));
        const [created] = await tx
          .insert(services)
          .values({ ...values, organizationId: orgId, sortOrder: Number(maxOrder) + 1 })
          .returning({ id: services.id });
        serviceId = created.id;
      }

      // Profissionais que realizam (só os da própria barbearia).
      const validStaff = new Set(
        (
          await tx
            .select({ id: staffMembers.id })
            .from(staffMembers)
            .where(and(eq(staffMembers.organizationId, orgId), isNull(staffMembers.deletedAt)))
        ).map((s) => s.id),
      );
      await tx.delete(staffServices).where(eq(staffServices.serviceId, serviceId));
      const enabled = data.staff.filter((s) => s.enabled && validStaff.has(s.staffMemberId));
      if (enabled.length) {
        await tx.insert(staffServices).values(
          enabled.map((s) => ({
            organizationId: orgId,
            staffMemberId: s.staffMemberId,
            serviceId,
            priceCents: s.price ? parseCurrencyToCents(s.price) || null : null,
            durationMin: s.durationMin === "" || s.durationMin === undefined ? null : s.durationMin,
          })),
        );
      }

      await audit(tx, {
        organizationId: orgId,
        actorId: ctx.user.id,
        entityType: "service",
        entityId: serviceId,
        action: data.id ? "updated" : "created",
      });
      return serviceId;
    });

    return { id };
  }, input.id ? "Serviço atualizado." : "Serviço cadastrado.");
}

export async function setServiceActive(id: string, isActive: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("services.manage");
    const db = await getDb();
    await db
      .update(services)
      .set({ isActive })
      .where(and(eq(services.id, id), eq(services.organizationId, ctx.organization.id)));
    return undefined;
  }, isActive ? "Serviço ativado." : "Serviço desativado. Ele não aparece mais na página de agendamento.");
}

/** Exclui; se o serviço já foi usado (agendamentos, comandas, clube), apenas desativa. */
export async function deleteService(id: string): Promise<ActionResult<{ deactivated: boolean }>> {
  const result = await runAction(async () => {
    const ctx = await requireActionContext("services.manage");
    const orgId = ctx.organization.id;
    const db = await getDb();
    return db.transaction(async (tx) => {
      const [service] = await tx
        .select()
        .from(services)
        .where(and(eq(services.id, id), eq(services.organizationId, orgId), isNull(services.deletedAt)));
      if (!service) throw new ActionError("Serviço não encontrado.");

      const [[a], [o], [p]] = await Promise.all([
        tx.select({ n: count() }).from(appointmentServices).where(eq(appointmentServices.serviceId, id)),
        tx.select({ n: count() }).from(orderItems).where(eq(orderItems.serviceId, id)),
        tx.select({ n: count() }).from(subscriptionPlanServices).where(eq(subscriptionPlanServices.serviceId, id)),
      ]);
      const inUse = a.n + o.n + p.n > 0;

      if (inUse) {
        await tx.update(services).set({ isActive: false }).where(eq(services.id, id));
      } else {
        await tx.update(services).set({ deletedAt: new Date(), isActive: false }).where(eq(services.id, id));
        await tx.delete(staffServices).where(eq(staffServices.serviceId, id));
      }
      await audit(tx, {
        organizationId: orgId,
        actorId: ctx.user.id,
        entityType: "service",
        entityId: id,
        action: inUse ? "deactivated_in_use" : "deleted",
        metadata: { name: service.name },
      });
      return { deactivated: inUse };
    });
  });
  if (result.ok) {
    result.message = result.data.deactivated
      ? "Este serviço já foi usado, então foi desativado em vez de excluído."
      : "Serviço excluído.";
  }
  return result;
}

export async function moveService(id: string, direction: "up" | "down"): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("services.manage");
    const orgId = ctx.organization.id;
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(services)
        .where(and(eq(services.id, id), eq(services.organizationId, orgId)));
      if (!current) throw new ActionError("Serviço não encontrado.");
      const siblings = await tx
        .select({ id: services.id, sortOrder: services.sortOrder })
        .from(services)
        .where(
          and(
            eq(services.organizationId, orgId),
            isNull(services.deletedAt),
            current.categoryId ? eq(services.categoryId, current.categoryId) : isNull(services.categoryId),
          ),
        )
        .orderBy(asc(services.sortOrder), asc(services.name));
      const index = siblings.findIndex((s) => s.id === id);
      const swapWith = siblings[direction === "up" ? index - 1 : index + 1];
      if (!swapWith) return;
      // Renumera para garantir ordens distintas e troca as duas posições.
      const reordered = [...siblings];
      reordered[index] = swapWith;
      reordered[direction === "up" ? index - 1 : index + 1] = siblings[index];
      for (const [i, s] of reordered.entries()) {
        await tx.update(services).set({ sortOrder: i + 1 }).where(eq(services.id, s.id));
      }
    });
    return undefined;
  });
}

export async function uploadServiceImage(formData: FormData): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("services.manage");
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ActionError("Selecione uma imagem.");
    const url = await saveUpload(file, { folder: `barbearias/${ctx.organization.id}/servicos`, kind: "image" });
    return { url };
  }, "Imagem enviada.");
}

export async function saveCategory(input: CategoryInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("services.manage");
    const data = parseInput(categorySchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    if (data.id) {
      await db
        .update(serviceCategories)
        .set({ name: data.name })
        .where(and(eq(serviceCategories.id, data.id), eq(serviceCategories.organizationId, orgId)));
    } else {
      const [{ maxOrder }] = await db
        .select({ maxOrder: sql<number>`coalesce(max(${serviceCategories.sortOrder}), 0)` })
        .from(serviceCategories)
        .where(eq(serviceCategories.organizationId, orgId));
      await db.insert(serviceCategories).values({ organizationId: orgId, name: data.name, sortOrder: Number(maxOrder) + 1 });
    }
    return undefined;
  }, input.id ? "Categoria renomeada." : "Categoria criada.");
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("services.manage");
    const orgId = ctx.organization.id;
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx
        .update(services)
        .set({ categoryId: null })
        .where(and(eq(services.categoryId, id), eq(services.organizationId, orgId)));
      await tx
        .delete(serviceCategories)
        .where(and(eq(serviceCategories.id, id), eq(serviceCategories.organizationId, orgId)));
    });
    return undefined;
  }, "Categoria excluída. Os serviços dela ficaram sem categoria.");
}
