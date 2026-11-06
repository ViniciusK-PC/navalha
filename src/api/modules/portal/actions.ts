import { and, eq, ne } from "drizzle-orm";
import type { WithRedirect } from "@/shared/action-result";
import { ActionError, isUniqueViolation, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { hashPassword } from "@/api/lib/auth/crypto";
import { createSession, destroySession, getSessionUser } from "@/api/lib/auth/session";
import { getDb } from "@/api/db";
import { appointments, clientPhotos, clientPreferences, clients, memberships, subscriptionPlans, subscriptionRequests, users } from "@/api/db/schema";
import { notifyRoles } from "@/api/lib/notify";
import { rateLimit } from "@/api/lib/rate-limit";
import { verifySignedId } from "@/api/lib/signing";
import { normalizeWhatsapp } from "@/shared/validators";
import { buildSearchText } from "@/api/modules/clients/search-text";
import { requirePortalAction } from "@/api/modules/portal/context";
import { clientAccountSchema, clientProfileSchema, type ClientAccountInput, type ClientProfileInput } from "@/shared/schemas/portal";

/** Liga a ficha do cliente (do agendamento) à conta e cria o vínculo de cliente com a barbearia. */
async function linkClient(userId: string, client: { id: string; organizationId: string }) {
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.update(clients).set({ userId }).where(eq(clients.id, client.id));
    await tx
      .insert(memberships)
      .values({ organizationId: client.organizationId, userId, role: "client" })
      .onConflictDoNothing();
    await tx.update(users).set({ lastOrganizationId: client.organizationId }).where(eq(users.id, userId));
  });
}

async function clientFromToken(token: string) {
  const appointmentId = verifySignedId("manage", token);
  if (!appointmentId) throw new ActionError("Link inválido. Use o link do seu agendamento.");
  const db = await getDb();
  const [row] = await db
    .select({ client: clients })
    .from(appointments)
    .innerJoin(clients, eq(clients.id, appointments.clientId))
    .where(eq(appointments.id, appointmentId));
  if (!row || row.client.deletedAt) throw new ActionError("Agendamento não encontrado.");
  return row.client;
}

/** Já logado: vincula a ficha desta barbearia à conta atual. */
export async function linkClientAccount(token: string): Promise<ActionResult<WithRedirect>> {
  const result = await runAction(async () => {
    const user = await getSessionUser();
    if (!user) throw new ActionError("Entre na sua conta primeiro.");
    const client = await clientFromToken(token);
    if (client.userId && client.userId !== user.id) throw new ActionError("Este cadastro já está ligado a outra conta.");
    await linkClient(user.id, client);
    return undefined;
  });
  if (!result.ok) return result;
  return { ok: true, data: { redirectTo: "/cliente?bem-vindo=1" } };
}

/** Cria a conta do cliente a partir do link do agendamento (o link comprova o WhatsApp). */
export async function createClientAccount(input: ClientAccountInput): Promise<ActionResult<WithRedirect>> {
  const result = await runAction(async () => {
    const data = parseInput(clientAccountSchema, input);
    if (!await rateLimit(`client-account:${data.token.slice(0, 40)}`, 5, 60 * 60 * 1000)) throw new ActionError("Muitas tentativas. Aguarde alguns minutos.");
    const client = await clientFromToken(data.token);
    if (client.userId) throw new ActionError("Você já tem uma conta. Entre com seu e-mail e senha.");
    const db = await getDb();
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, data.email));
    if (existing) {
      throw new ActionError("Já existe uma conta com este e-mail.", { email: "Já existe uma conta com este e-mail. Entre nela e volte a este link para ligar seu cadastro." });
    }
    let userId: string;
    try {
      const [created] = await db
        .insert(users)
        .values({
          email: data.email,
          passwordHash: await hashPassword(data.password),
          fullName: client.fullName,
          phone: client.phoneWhatsapp,
          emailVerifiedAt: new Date(),
          lastOrganizationId: client.organizationId,
        })
        .returning({ id: users.id });
      userId = created.id;
    } catch (e) {
      if (isUniqueViolation(e)) throw new ActionError("Já existe uma conta com este e-mail.", { email: "Já existe uma conta com este e-mail." });
      throw e;
    }
    await linkClient(userId, client);
    if (!client.email) await db.update(clients).set({ email: data.email }).where(eq(clients.id, client.id));
    await createSession(userId);
    return undefined;
  });
  if (!result.ok) return result;
  return { ok: true, data: { redirectTo: "/cliente?bem-vindo=1" } };
}

export async function switchPortalOrganization(organizationId: string): Promise<void> {
  const ctx = await requirePortalAction();
  if (!ctx.organizations.some((o) => o.id === organizationId)) return;
  const db = await getDb();
  await db.update(users).set({ lastOrganizationId: organizationId }).where(eq(users.id, ctx.user.id));
}

export async function updateClientProfile(input: ClientProfileInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requirePortalAction();
    const data = parseInput(clientProfileSchema, input);
    const phone = normalizeWhatsapp(data.whatsapp)!;
    const db = await getDb();
    const [dup] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.organizationId, ctx.organization.id), eq(clients.phoneWhatsapp, phone), ne(clients.id, ctx.client.id)));
    if (dup) throw new ActionError("Este WhatsApp já está em outro cadastro. Fale com a barbearia.", { whatsapp: "WhatsApp já cadastrado." });
    await db
      .update(clients)
      .set({
        fullName: data.fullName,
        phoneWhatsapp: phone,
        email: data.email || null,
        birthDate: data.birthDate || null,
        marketingConsentAt: data.marketing ? (ctx.client.marketingConsentAt ?? new Date()) : null,
        searchText: buildSearchText(data.fullName, phone, data.email || null),
      })
      .where(eq(clients.id, ctx.client.id));
    await db.update(users).set({ fullName: data.fullName, phone }).where(eq(users.id, ctx.user.id));
    return undefined;
  }, "Dados atualizados.");
}

export async function requestPortalSubscription(planId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requirePortalAction();
    const db = await getDb();
    const [plan] = await db
      .select({ id: subscriptionPlans.id, name: subscriptionPlans.name })
      .from(subscriptionPlans)
      .where(and(eq(subscriptionPlans.id, planId), eq(subscriptionPlans.organizationId, ctx.organization.id), eq(subscriptionPlans.isActive, true)));
    if (!plan) throw new ActionError("Plano indisponível.");
    await db.insert(subscriptionRequests).values({ organizationId: ctx.organization.id, planId: plan.id, name: ctx.client.fullName, phoneWhatsapp: ctx.client.phoneWhatsapp });
    await notifyRoles(db, ctx.organization.id, ["admin", "receptionist"], {
      type: "subscription_request",
      title: `${ctx.client.fullName} quer assinar o ${plan.name}`,
      body: "Pedido feito pelo portal do cliente. Combine o pagamento pelo WhatsApp.",
      link: "/app/clube",
    });
    return undefined;
  }, "Pedido enviado! A barbearia vai falar com você pelo WhatsApp.");
}

/**
 * LGPD: apaga a conta e anonimiza o cadastro nesta barbearia. O histórico de atendimentos
 * continua para a contabilidade da barbearia, mas sem nome, telefone, e-mail ou fotos.
 */
export async function deleteMyAccount(confirm: string): Promise<ActionResult<WithRedirect>> {
  const result = await runAction(async () => {
    const ctx = await requirePortalAction();
    if (confirm.trim().toUpperCase() !== "EXCLUIR") throw new ActionError("Digite EXCLUIR para confirmar.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      for (const o of ctx.organizations) {
        const [c] = await tx.select({ id: clients.id }).from(clients).where(and(eq(clients.organizationId, o.id), eq(clients.userId, ctx.user.id)));
        if (!c) continue;
        await tx
          .update(clients)
          .set({
            fullName: "Cliente removido",
            phoneWhatsapp: `removido-${c.id.slice(0, 8)}`,
            email: null,
            birthDate: null,
            cpf: null,
            notes: null,
            tags: [],
            userId: null,
            marketingConsentAt: null,
            searchText: "",
            deletedAt: new Date(),
          })
          .where(eq(clients.id, c.id));
        await tx.delete(clientPreferences).where(eq(clientPreferences.clientId, c.id));
        await tx.delete(clientPhotos).where(eq(clientPhotos.clientId, c.id));
      }
      await tx.delete(memberships).where(and(eq(memberships.userId, ctx.user.id), eq(memberships.role, "client")));
      const [other] = await tx.select({ id: memberships.id }).from(memberships).where(eq(memberships.userId, ctx.user.id)).limit(1);
      if (!other) await tx.delete(users).where(eq(users.id, ctx.user.id));
    });
    await destroySession();
    return undefined;
  });
  if (!result.ok) return result;
  return { ok: true, data: { redirectTo: "/?conta-excluida=1" } };
}
