import "server-only";
import { and, asc, eq, gt, inArray, isNull, lt, notInArray } from "drizzle-orm";
import type { Db, Tx } from "@/api/db";
import { appointments, clients, services, staffMembers, staffServices, walkInQueue } from "@/api/db/schema";
import { buildSearchText } from "@/api/modules/clients/search-text";

/** Cliente genérico usado para quem entra na fila só com o primeiro nome. */
export async function walkInClient(tx: Tx, organizationId: string) {
  const phone = `avulso-${organizationId}`;
  const [existing] = await tx
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.organizationId, organizationId), eq(clients.phoneWhatsapp, phone)));
  if (existing) return existing.id;
  const [created] = await tx
    .insert(clients)
    .values({
      organizationId,
      fullName: "Cliente avulso",
      phoneWhatsapp: phone,
      searchText: buildSearchText("Cliente avulso", ""),
      tags: ["avulso"],
      notes: "Usado para atendimentos da fila sem cadastro.",
    })
    .returning({ id: clients.id });
  return created.id;
}

export type QueueEntry = {
  id: string;
  displayName: string;
  clientId: string | null;
  serviceIds: string[];
  serviceNames: string[];
  preferredStaffId: string | null;
  position: number;
  arrivedAt: Date;
  estimatedWaitMin: number;
  estimatedStaffId: string | null;
  durationMin: number;
};

/** Fila de espera com tempo estimado: simula cada barbeiro ficando livre na ordem da fila. */
export async function queueWithEstimates(db: Db | Tx, organizationId: string): Promise<QueueEntry[]> {
  const now = Date.now();
  const entries = await db
    .select()
    .from(walkInQueue)
    .where(and(eq(walkInQueue.organizationId, organizationId), eq(walkInQueue.status, "waiting")))
    .orderBy(asc(walkInQueue.position), asc(walkInQueue.arrivedAt));
  if (!entries.length) return [];

  const barbers = await db
    .select({ id: staffMembers.id })
    .from(staffMembers)
    .where(and(eq(staffMembers.organizationId, organizationId), eq(staffMembers.isBarber, true), eq(staffMembers.isActive, true), isNull(staffMembers.deletedAt)));
  const barberIds = barbers.map((b) => b.id);
  const busyNow = barberIds.length
    ? await db
        .select({ staffMemberId: appointments.staffMemberId, endsAt: appointments.endsAt })
        .from(appointments)
        .where(
          and(
            inArray(appointments.staffMemberId, barberIds),
            notInArray(appointments.status, ["cancelled", "no_show", "completed"]),
            lt(appointments.startsAt, new Date(now + 5 * 60_000)),
            gt(appointments.endsAt, new Date(now)),
          ),
        )
    : [];
  const freeAt = new Map<string, number>(barberIds.map((id) => [id, now]));
  for (const b of busyNow) freeAt.set(b.staffMemberId, Math.max(freeAt.get(b.staffMemberId) ?? now, b.endsAt.getTime()));

  const allServiceIds = [...new Set(entries.flatMap((e) => e.serviceIds))];
  const svc = allServiceIds.length ? await db.select().from(services).where(inArray(services.id, allServiceIds)) : [];
  const links = allServiceIds.length && barberIds.length
    ? await db.select().from(staffServices).where(and(inArray(staffServices.serviceId, allServiceIds), inArray(staffServices.staffMemberId, barberIds)))
    : [];

  return entries.map((e) => {
    const durationMin = e.serviceIds.reduce((n, id) => n + (svc.find((s) => s.id === id)?.durationMin ?? 0), 0) || 30;
    const capable = barberIds.filter(
      (id) => (!e.preferredStaffId || id === e.preferredStaffId) && e.serviceIds.every((sid) => links.some((l) => l.staffMemberId === id && l.serviceId === sid)),
    );
    const pool = capable.length ? capable : e.preferredStaffId ? [e.preferredStaffId] : barberIds;
    let best: string | null = null;
    for (const id of pool) if (best === null || (freeAt.get(id) ?? now) < (freeAt.get(best) ?? now)) best = id;
    const start = best ? (freeAt.get(best) ?? now) : now;
    if (best) freeAt.set(best, start + durationMin * 60_000);
    return {
      id: e.id,
      displayName: e.displayName,
      clientId: e.clientId,
      serviceIds: e.serviceIds,
      serviceNames: e.serviceIds.map((id) => svc.find((s) => s.id === id)?.name ?? "").filter(Boolean),
      preferredStaffId: e.preferredStaffId,
      position: e.position,
      arrivedAt: e.arrivedAt,
      estimatedWaitMin: Math.max(0, Math.round((start - now) / 60_000)),
      estimatedStaffId: best,
      durationMin,
    };
  });
}
