import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { ActionError, isUniqueViolation, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb, type Tx } from "@/api/db";
import {
  appointments,
  clientNotes,
  clientPhotos,
  clientPreferences,
  clients,
  clientSubscriptions,
  loyaltyCards,
  loyaltyTransactions,
  messageLogs,
  orders,
  reviews,
  staffMembers,
  waitlistEntries,
  walkInQueue,
} from "@/api/db/schema";
import { canSeeClientContact } from "@/shared/permissions";
import { formatDate, formatPhone } from "@/shared/format";
import { saveUpload, uploadPath } from "@/api/lib/uploads";
import { normalizeWhatsapp, onlyDigits } from "@/shared/validators";
import { searchClientsQuick } from "@/api/modules/clients/queries";
import { buildSearchText } from "@/api/modules/clients/search-text";
import {
  clientSchema,
  importRowSchema,
  noteSchema,
  preferencesSchema,
  type ClientInput,
  type ImportRow,
  type NoteInput,
  type PreferencesInput,
} from "@/shared/schemas/clients";

async function ownClient(tx: Tx, orgId: string, id: string) {
  const [c] = await tx
    .select()
    .from(clients)
    .where(and(eq(clients.id, id), eq(clients.organizationId, orgId), isNull(clients.deletedAt)));
  if (!c) throw new ActionError("Cliente não encontrado.");
  return c;
}

export async function saveClient(input: ClientInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext(input.id ? "clients.edit" : "clients.create");
    const data = parseInput(clientSchema, input);
    const orgId = ctx.organization.id;
    const phone = normalizeWhatsapp(data.phoneWhatsapp)!;
    const db = await getDb();

    const values = {
      fullName: data.fullName,
      phoneWhatsapp: phone,
      email: data.email || null,
      birthDate: data.birthDate || null,
      cpf: data.cpf ? onlyDigits(data.cpf) : null,
      gender: data.gender || null,
      source: data.source || null,
      preferredStaffId: data.preferredStaffId || null,
      tags: (data.tags ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10),
      notes: data.notes || null,
      searchText: buildSearchText(data.fullName, phone, data.email),
    };

    try {
      const id = await db.transaction(async (tx) => {
        if (values.preferredStaffId) {
          const [s] = await tx
            .select({ id: staffMembers.id })
            .from(staffMembers)
            .where(and(eq(staffMembers.id, values.preferredStaffId), eq(staffMembers.organizationId, orgId)));
          if (!s) throw new ActionError("Barbeiro inválido.");
        }
        if (data.id) {
          const current = await ownClient(tx, orgId, data.id);
          await tx
            .update(clients)
            .set({
              ...values,
              marketingConsentAt: data.marketingConsent ? (current.marketingConsentAt ?? new Date()) : null,
            })
            .where(eq(clients.id, data.id));
          return data.id;
        }
        const [created] = await tx
          .insert(clients)
          .values({
            ...values,
            organizationId: orgId,
            marketingConsentAt: data.marketingConsent ? new Date() : null,
          })
          .returning({ id: clients.id });
        await audit(tx, { organizationId: orgId, actorId: ctx.user.id, entityType: "client", entityId: created.id, action: "created" });
        return created.id;
      });
      return { id };
    } catch (error) {
      if (isUniqueViolation(error)) {
        const [dup] = await db
          .select({ id: clients.id, fullName: clients.fullName })
          .from(clients)
          .where(and(eq(clients.organizationId, orgId), eq(clients.phoneWhatsapp, phone), isNull(clients.deletedAt)));
        throw new ActionError("Já existe um cliente com este WhatsApp.", {
          phoneWhatsapp: `Já existe um cliente com este WhatsApp: ${dup?.fullName ?? ""}`,
          duplicateId: dup?.id ?? "",
        });
      }
      throw error;
    }
  }, input.id ? "Cliente atualizado." : "Cliente cadastrado com sucesso!");
}

/** Cadastro rápido (agenda, fila, comanda): nome + WhatsApp. Reaproveita se o WhatsApp já existir. */
export async function quickCreateClient(input: { fullName: string; phoneWhatsapp: string }): Promise<ActionResult<{ id: string; fullName: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("clients.create");
    const fullName = input.fullName.trim();
    if (fullName.length < 2) throw new ActionError("Informe o nome do cliente.", { fullName: "Informe o nome do cliente." });
    const phone = normalizeWhatsapp(input.phoneWhatsapp);
    if (!phone) throw new ActionError("Informe um WhatsApp válido com DDD.", { phoneWhatsapp: "Informe um WhatsApp válido com DDD." });
    const db = await getDb();
    const [existing] = await db
      .select({ id: clients.id, fullName: clients.fullName })
      .from(clients)
      .where(and(eq(clients.organizationId, ctx.organization.id), eq(clients.phoneWhatsapp, phone), isNull(clients.deletedAt)));
    if (existing) return existing;
    const [created] = await db
      .insert(clients)
      .values({
        organizationId: ctx.organization.id,
        fullName,
        phoneWhatsapp: phone,
        searchText: buildSearchText(fullName, phone),
        source: "walk_by",
      })
      .returning({ id: clients.id, fullName: clients.fullName });
    return created;
  });
}

export async function searchClients(term: string) {
  const ctx = await requireActionContext("clients.view");
  const rows = await searchClientsQuick(ctx.organization.id, term);
  const showPhone = canSeeClientContact(ctx.role, ctx.settings);
  return rows.map((r) => ({ ...r, phoneWhatsapp: showPhone ? r.phoneWhatsapp : null }));
}

export async function savePreferences(input: PreferencesInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("clients.preferences");
    const data = parseInput(preferencesSchema, input);
    const orgId = ctx.organization.id;
    const clean = (r: Record<string, string>) => Object.fromEntries(Object.entries(r).filter(([, v]) => v.trim()));
    const db = await getDb();
    await db.transaction(async (tx) => {
      await ownClient(tx, orgId, data.clientId);
      const values = {
        hair: clean(data.hair),
        beard: clean(data.beard),
        sensitivities: data.sensitivities || null,
        notes: data.notes || null,
        updatedBy: ctx.user.id,
      };
      await tx
        .insert(clientPreferences)
        .values({ clientId: data.clientId, organizationId: orgId, ...values })
        .onConflictDoUpdate({ target: clientPreferences.clientId, set: values });
    });
    return undefined;
  }, "Ficha do corte salva.");
}

export async function uploadClientPhoto(formData: FormData): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("clients.preferences");
    const clientId = String(formData.get("clientId") ?? "");
    const kind = String(formData.get("kind") ?? "after") as "before" | "after" | "reference";
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ActionError("Selecione uma foto.");
    if (!["before", "after", "reference"].includes(kind)) throw new ActionError("Tipo de foto inválido.");
    const orgId = ctx.organization.id;
    const db = await getDb();
    await db.transaction((tx) => ownClient(tx, orgId, clientId));
    const url = await saveUpload(file, { folder: `clientes/${orgId}/${clientId}`, kind: "image" });
    const storagePath = uploadPath(url);
    await db.insert(clientPhotos).values({
      organizationId: orgId,
      clientId,
      storagePath,
      kind,
      caption: String(formData.get("caption") ?? "") || null,
      createdBy: ctx.user.id,
    });
    return { url };
  }, "Foto adicionada à ficha.");
}

export async function deleteClientPhoto(photoId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("clients.preferences");
    const db = await getDb();
    const [removed] = await db
      .delete(clientPhotos)
      .where(and(eq(clientPhotos.id, photoId), eq(clientPhotos.organizationId, ctx.organization.id)))
      .returning({ clientId: clientPhotos.clientId });
    return undefined;
  }, "Foto removida.");
}

export async function addClientNote(input: NoteInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("clients.preferences");
    const data = parseInput(noteSchema, input);
    const db = await getDb();
    await db.transaction(async (tx) => {
      await ownClient(tx, ctx.organization.id, data.clientId);
      await tx.insert(clientNotes).values({
        organizationId: ctx.organization.id,
        clientId: data.clientId,
        authorId: ctx.user.id,
        content: data.content,
      });
    });
    return undefined;
  }, "Anotação adicionada.");
}

export async function setOnlineBookingBlocked(clientId: string, blocked: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("clients.edit");
    const db = await getDb();
    await db.transaction(async (tx) => {
      await ownClient(tx, ctx.organization.id, clientId);
      await tx
        .update(clients)
        .set({ onlineBookingBlocked: blocked, ...(blocked ? {} : { noShowCount: 0 }) })
        .where(eq(clients.id, clientId));
      await tx.insert(clientNotes).values({
        organizationId: ctx.organization.id,
        clientId,
        authorId: ctx.user.id,
        type: "status_change",
        content: blocked ? "Agendamento online bloqueado." : "Agendamento online liberado (faltas zeradas).",
      });
    });
    return undefined;
  }, blocked ? "Agendamento online bloqueado para este cliente." : "Agendamento online liberado.");
}

/** Exclui (sem histórico) ou anonimiza (com histórico), conforme a LGPD. */
export async function deleteClient(clientId: string): Promise<ActionResult<{ anonymized: boolean }>> {
  const result = await runAction(async () => {
    const ctx = await requireActionContext("clients.delete");
    const orgId = ctx.organization.id;
    const db = await getDb();
    return db.transaction(async (tx) => {
      const client = await ownClient(tx, orgId, clientId);
      const [appt] = await tx.select({ id: appointments.id }).from(appointments).where(eq(appointments.clientId, clientId)).limit(1);
      const [order] = await tx.select({ id: orders.id }).from(orders).where(eq(orders.clientId, clientId)).limit(1);
      const anonymize = !!appt || !!order;
      if (anonymize) {
        await tx
          .update(clients)
          .set({
            fullName: "Cliente removido",
            phoneWhatsapp: `anon-${clientId}`,
            email: null,
            birthDate: null,
            cpf: null,
            gender: null,
            notes: null,
            tags: [],
            searchText: "",
            marketingConsentAt: null,
            deletedAt: new Date(),
          })
          .where(eq(clients.id, clientId));
        await tx.delete(clientPhotos).where(eq(clientPhotos.clientId, clientId));
        await tx.delete(clientPreferences).where(eq(clientPreferences.clientId, clientId));
        await tx.delete(clientNotes).where(eq(clientNotes.clientId, clientId));
      } else {
        await tx.update(clients).set({ deletedAt: new Date(), phoneWhatsapp: `del-${clientId}` }).where(eq(clients.id, clientId));
      }
      await audit(tx, {
        organizationId: orgId,
        actorId: ctx.user.id,
        entityType: "client",
        entityId: clientId,
        action: anonymize ? "anonymized" : "deleted",
        metadata: { name: client.fullName },
      });
      return { anonymized: anonymize };
    });
  });
  if (result.ok) result.message = result.data.anonymized ? "Dados do cliente anonimizados." : "Cliente excluído.";
  return result;
}

/** Junta um cadastro duplicado no principal, movendo todo o histórico. */
export async function mergeClients(mainId: string, duplicateId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("clients.delete");
    if (mainId === duplicateId) throw new ActionError("Escolha dois cadastros diferentes.");
    const orgId = ctx.organization.id;
    const db = await getDb();
    await db.transaction(async (tx) => {
      const main = await ownClient(tx, orgId, mainId);
      const dup = await ownClient(tx, orgId, duplicateId);
      const move = { clientId: mainId };
      await tx.update(appointments).set(move).where(eq(appointments.clientId, duplicateId));
      await tx.update(orders).set(move).where(eq(orders.clientId, duplicateId));
      await tx.update(clientPhotos).set(move).where(eq(clientPhotos.clientId, duplicateId));
      await tx.update(clientNotes).set(move).where(eq(clientNotes.clientId, duplicateId));
      await tx.update(clientSubscriptions).set(move).where(eq(clientSubscriptions.clientId, duplicateId));
      await tx.update(reviews).set(move).where(eq(reviews.clientId, duplicateId));
      await tx.update(waitlistEntries).set(move).where(eq(waitlistEntries.clientId, duplicateId));
      await tx.update(walkInQueue).set(move).where(eq(walkInQueue.clientId, duplicateId));
      await tx.update(messageLogs).set(move).where(eq(messageLogs.clientId, duplicateId));
      await tx.update(loyaltyTransactions).set(move).where(eq(loyaltyTransactions.clientId, duplicateId));

      const cards = await tx.select().from(loyaltyCards).where(inArray(loyaltyCards.clientId, [mainId, duplicateId]));
      const dupCard = cards.find((c) => c.clientId === duplicateId);
      const mainCard = cards.find((c) => c.clientId === mainId);
      if (dupCard && mainCard) {
        await tx
          .update(loyaltyCards)
          .set({ stamps: mainCard.stamps + dupCard.stamps, rewardsAvailable: mainCard.rewardsAvailable + dupCard.rewardsAvailable })
          .where(eq(loyaltyCards.id, mainCard.id));
        await tx.delete(loyaltyCards).where(eq(loyaltyCards.id, dupCard.id));
      } else if (dupCard) {
        await tx.update(loyaltyCards).set({ clientId: mainId }).where(eq(loyaltyCards.id, dupCard.id));
      }

      const [mainPrefs] = await tx.select().from(clientPreferences).where(eq(clientPreferences.clientId, mainId));
      if (!mainPrefs) await tx.update(clientPreferences).set({ clientId: mainId }).where(eq(clientPreferences.clientId, duplicateId));
      else await tx.delete(clientPreferences).where(eq(clientPreferences.clientId, duplicateId));

      await tx
        .update(clients)
        .set({
          visitsCount: main.visitsCount + dup.visitsCount,
          totalSpentCents: main.totalSpentCents + dup.totalSpentCents,
          noShowCount: main.noShowCount + dup.noShowCount,
          lastVisitAt:
            main.lastVisitAt && dup.lastVisitAt
              ? new Date(Math.max(main.lastVisitAt.getTime(), dup.lastVisitAt.getTime()))
              : (main.lastVisitAt ?? dup.lastVisitAt),
          email: main.email ?? dup.email,
          birthDate: main.birthDate ?? dup.birthDate,
          tags: [...new Set([...main.tags, ...dup.tags])],
        })
        .where(eq(clients.id, mainId));
      await tx
        .update(clients)
        .set({ deletedAt: new Date(), mergedIntoId: mainId, phoneWhatsapp: `merged-${duplicateId}` })
        .where(eq(clients.id, duplicateId));
      await tx.insert(clientNotes).values({
        organizationId: orgId,
        clientId: mainId,
        authorId: ctx.user.id,
        type: "system",
        content: `Cadastro duplicado “${dup.fullName}” mesclado neste.`,
      });
      await audit(tx, {
        organizationId: orgId,
        actorId: ctx.user.id,
        entityType: "client",
        entityId: mainId,
        action: "merged",
        metadata: { duplicateId, duplicateName: dup.fullName },
      });
    });
    return undefined;
  }, "Cadastros mesclados. Todo o histórico foi mantido.");
}

export type ImportResult = { imported: number; errors: { line: number; name: string; error: string }[] };

export async function importClients(rows: ImportRow[]): Promise<ActionResult<ImportResult>> {
  return runAction(async () => {
    const ctx = await requireActionContext("clients.create");
    if (rows.length > 5000) throw new ActionError("Importe no máximo 5.000 clientes por vez.");
    const orgId = ctx.organization.id;
    const db = await getDb();
    const existing = new Set(
      (
        await db
          .select({ phone: clients.phoneWhatsapp })
          .from(clients)
          .where(and(eq(clients.organizationId, orgId), isNull(clients.deletedAt)))
      ).map((r) => r.phone),
    );

    const errors: ImportResult["errors"] = [];
    const valid: (typeof clients.$inferInsert)[] = [];
    rows.forEach((raw, i) => {
      const line = i + 2; // linha 1 é o cabeçalho
      const row = importRowSchema.safeParse(raw);
      const name = String(raw?.fullName ?? "").trim();
      if (!row.success || name.length < 2) return errors.push({ line, name, error: "Nome obrigatório." });
      const phone = normalizeWhatsapp(row.data.phoneWhatsapp ?? "");
      if (!phone) return errors.push({ line, name, error: "WhatsApp inválido." });
      if (existing.has(phone)) return errors.push({ line, name, error: "WhatsApp já cadastrado." });
      const email = row.data.email?.trim().toLowerCase() || null;
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return errors.push({ line, name, error: "E-mail inválido." });
      const birth = parseBirth(row.data.birthDate);
      existing.add(phone);
      valid.push({
        organizationId: orgId,
        fullName: name,
        phoneWhatsapp: phone,
        email,
        birthDate: birth,
        notes: row.data.notes?.trim() || null,
        searchText: buildSearchText(name, phone, email),
        source: "other",
      });
    });

    if (valid.length) {
      await db.transaction(async (tx) => {
        for (let i = 0; i < valid.length; i += 500) await tx.insert(clients).values(valid.slice(i, i + 500));
        await audit(tx, {
          organizationId: orgId,
          actorId: ctx.user.id,
          entityType: "client",
          action: "imported",
          metadata: { imported: valid.length, errors: errors.length },
        });
      });
    }
    return { imported: valid.length, errors };
  });
}

/** Aceita 31/12/1990, 1990-12-31 ou vazio. */
function parseBirth(value?: string): string | null {
  const v = (value ?? "").trim();
  let m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? v : null;
}

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Exporta os clientes em CSV (separador ";" para abrir direto no Excel em português). */
export async function exportClientsCsv(): Promise<Response> {
  const ctx = await requireActionContext("clients.export", { read: true });
  const db = await getDb();
  const rows = await db
    .select()
    .from(clients)
    .where(and(eq(clients.organizationId, ctx.organization.id), isNull(clients.deletedAt)))
    .orderBy(asc(clients.fullName));

  const header = ["Nome", "WhatsApp", "E-mail", "Nascimento", "Visitas", "Total gasto (R$)", "Última visita", "Etiquetas", "Aceita marketing"];
  const lines = rows.map((c) =>
    [
      c.fullName,
      formatPhone(c.phoneWhatsapp),
      c.email,
      c.birthDate ? c.birthDate.split("-").reverse().join("/") : "",
      c.visitsCount,
      (c.totalSpentCents / 100).toFixed(2).replace(".", ","),
      c.lastVisitAt ? formatDate(c.lastVisitAt) : "",
      c.tags.join(", "),
      c.marketingConsentAt ? "Sim" : "Não",
    ]
      .map(csvCell)
      .join(";"),
  );
  await audit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    entityType: "client",
    action: "exported",
    metadata: { count: rows.length },
  });

  return new Response("﻿" + [header.join(";"), ...lines].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clientes-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
