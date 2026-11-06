import { and, eq, isNull } from "drizzle-orm";
import type { WithRedirect } from "@/shared/action-result";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import {
  closedDates,
  featureInterest,
  memberships,
  openingHours,
  organizations,
  organizationSettings,
  paymentMethods,
  planChangeRequests,
  platformAdmins,
  users,
} from "@/api/db/schema";
import { sendEmail } from "@/api/lib/email/send";
import { parseCurrencyToCents } from "@/shared/format";
import { notificationTypeLabels, saasPlanLabels } from "@/shared/i18n/pt-BR";
import { exportOrganizationZip } from "@/api/modules/settings/export-data";
import { saveUpload } from "@/api/lib/uploads";
import { getBaseUrl } from "@/api/lib/url";
import { normalizeWhatsapp, onlyDigits } from "@/shared/validators";
import { weekToRows } from "@/shared/schemas/hours";
import { runMaintenance } from "@/api/modules/maintenance/server";
import { isSlugAvailable } from "@/api/modules/organizations/create-organization";
import {
  bookingSettingsSchema,
  brandingSchema,
  closedDateSchema,
  clubLoyaltySettingsSchema,
  commissionSettingsSchema,
  INTEGRATIONS,
  openingHoursSchema,
  organizationInfoSchema,
  paymentSettingsSchema,
  permissionSettingsSchema,
  type BookingSettingsInput,
  type ClubLoyaltySettingsInput,
  type CommissionSettingsInput,
  type OpeningHoursInput,
  type OrganizationInfoInput,
  type PaymentSettingsInput,
  type PermissionSettingsInput,
} from "@/shared/schemas/settings";

const BASE = "/app/configuracoes";

async function updateSettings(organizationId: string, values: Partial<typeof organizationSettings.$inferInsert>) {
  const db = await getDb();
  await db.update(organizationSettings).set(values).where(eq(organizationSettings.organizationId, organizationId));
}

export async function saveOrganizationInfo(input: OrganizationInfoInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const data = parseInput(organizationInfoSchema, input);
    const db = await getDb();
    await db.transaction(async (tx) => {
      if (!(await isSlugAvailable(tx, data.slug, ctx.organization.id))) {
        throw new ActionError("Este link já está em uso.", { slug: "Este link já está em uso. Escolha outro." });
      }
      await tx
        .update(organizations)
        .set({
          name: data.name,
          legalName: data.legalName || null,
          document: data.document ? onlyDigits(data.document) : null,
          phone: data.phone ? normalizeWhatsapp(data.phone) : null,
          whatsapp: normalizeWhatsapp(data.whatsapp),
          email: data.email || null,
          instagram: data.instagram ? data.instagram.replace(/^@/, "") : null,
          cep: data.cep ? onlyDigits(data.cep) : null,
          street: data.street || null,
          number: data.number || null,
          complement: data.complement || null,
          district: data.district || null,
          city: data.city,
          state: data.state,
          description: data.description || null,
          slug: data.slug,
        })
        .where(eq(organizations.id, ctx.organization.id));
    });
    return undefined;
  }, "Dados da barbearia salvos.");
}

export async function saveOpeningHours(input: OpeningHoursInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const data = parseInput(openingHoursSchema, input);
    const rows = weekToRows(data.days);
    if (!rows.length) throw new ActionError("A barbearia precisa abrir pelo menos um dia na semana.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx.delete(openingHours).where(eq(openingHours.organizationId, ctx.organization.id));
      await tx.insert(openingHours).values(rows.map((r) => ({ ...r, organizationId: ctx.organization.id })));
    });
    return undefined;
  }, "Horário de funcionamento salvo.");
}

export async function addClosedDate(input: z.input<typeof closedDateSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const data = parseInput(closedDateSchema, input);
    const db = await getDb();
    await db
      .insert(closedDates)
      .values({ organizationId: ctx.organization.id, date: data.date, reason: data.reason || null })
      .onConflictDoUpdate({ target: [closedDates.organizationId, closedDates.date], set: { reason: data.reason || null } });
    return undefined;
  }, "Data fechada adicionada. Ela some da página de agendamento.");
}

export async function removeClosedDate(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const db = await getDb();
    await db.delete(closedDates).where(and(eq(closedDates.id, id), eq(closedDates.organizationId, ctx.organization.id)));
    return undefined;
  }, "Data removida.");
}

export async function uploadCover(formData: FormData): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ActionError("Selecione uma imagem.");
    const url = await saveUpload(file, { folder: `barbearias/${ctx.organization.id}`, kind: "image" });
    const db = await getDb();
    await db.update(organizations).set({ coverUrl: url }).where(eq(organizations.id, ctx.organization.id));
    return { url };
  }, "Foto de capa atualizada.");
}

export async function saveBranding(input: z.input<typeof brandingSchema> & { removeLogo?: boolean; removeCover?: boolean }): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const data = parseInput(brandingSchema, input);
    const db = await getDb();
    await db
      .update(organizations)
      .set({
        accentColor: data.accentColor || null,
        ...(input.removeLogo ? { logoUrl: null } : {}),
        ...(input.removeCover ? { coverUrl: null } : {}),
      })
      .where(eq(organizations.id, ctx.organization.id));
    return undefined;
  }, "Identidade visual salva.");
}

export async function saveBookingSettings(input: BookingSettingsInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const d = parseInput(bookingSettingsSchema, input);
    await updateSettings(ctx.organization.id, {
      onlineBookingEnabled: d.onlineBookingEnabled,
      operationMode: d.operationMode,
      slotIntervalMin: d.slotIntervalMin,
      minAdvanceMin: d.minAdvanceMin,
      maxAdvanceDays: d.maxAdvanceDays,
      bufferMin: d.bufferMin,
      allowChooseBarber: d.allowChooseBarber,
      cancelDeadlineHours: d.cancelDeadlineHours,
      maxFutureBookingsPerClient: d.maxFutureBookingsPerClient,
      blockAfterNoShows: d.blockAfterNoShows,
      confirmationMessage: d.confirmationMessage || null,
      googleReviewUrl: d.googleReviewUrl || null,
    });
    return undefined;
  }, "Agendamento online salvo.");
}

export async function savePaymentSettings(input: PaymentSettingsInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const d = parseInput(paymentSettingsSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    await db.transaction(async (tx) => {
      for (const m of d.methods) {
        await tx
          .update(paymentMethods)
          .set({ feePercent: Number(m.feePercent), isActive: m.isActive })
          .where(and(eq(paymentMethods.id, m.id), eq(paymentMethods.organizationId, orgId)));
      }
      await tx
        .update(organizationSettings)
        .set({
          pixKeyType: d.pixKey ? d.pixKeyType || null : null,
          pixKey: d.pixKey || null,
          pixBeneficiaryName: d.pixKey ? d.pixBeneficiaryName || null : null,
          pixCity: d.pixKey ? d.pixCity || null : null,
          requireOpenCash: d.requireOpenCash,
          maxDiscountPercentStaff: Number(d.maxDiscountPercentStaff),
        })
        .where(eq(organizationSettings.organizationId, orgId));
    });
    return undefined;
  }, "Pagamentos salvos.");
}

export async function saveCommissionSettings(input: CommissionSettingsInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const d = parseInput(commissionSettingsSchema, input);
    const value = d.subscriptionCommissionMode === "fixed" ? parseCurrencyToCents(d.subscriptionCommissionValue) : Math.round(Number(d.subscriptionCommissionValue.replace(",", ".")));
    if (!Number.isFinite(value) || value < 0 || (d.subscriptionCommissionMode === "percent" && value > 100)) {
      throw new ActionError("Valor inválido.", { subscriptionCommissionValue: d.subscriptionCommissionMode === "percent" ? "Use de 0 a 100%." : "Informe um valor válido." });
    }
    await updateSettings(ctx.organization.id, {
      commissionBase: d.commissionBase,
      tipsToBarber: d.tipsToBarber,
      subscriptionCommissionMode: d.subscriptionCommissionMode,
      subscriptionCommissionValue: value,
    });
    return undefined;
  }, "Regras de comissão salvas.");
}

export async function saveClubLoyaltySettings(input: ClubLoyaltySettingsInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const d = parseInput(clubLoyaltySettingsSchema, input);
    await updateSettings(ctx.organization.id, { clubToleranceDays: d.clubToleranceDays, defaultReturnDays: d.defaultReturnDays });
    return undefined;
  }, "Configurações salvas.");
}

export async function savePermissionSettings(input: PermissionSettingsInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("team.manage");
    const d = parseInput(permissionSettingsSchema, input);
    await updateSettings(ctx.organization.id, d);
    const db = await getDb();
    await audit(db, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "settings", action: "permissions_changed", metadata: d });
    return undefined;
  }, "Permissões da equipe salvas.");
}

/** Avisos que cada pessoa quer receber (vale só para o próprio usuário). */
export async function saveNotificationPrefs(prefs: Record<string, boolean>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("profile.edit");
    const clean = Object.fromEntries(Object.keys(notificationTypeLabels).map((k) => [k, prefs[k] !== false]));
    const db = await getDb();
    await db.update(users).set({ notificationPrefs: clean }).where(eq(users.id, ctx.user.id));
    return undefined;
  }, "Preferências de avisos salvas.");
}

export async function registerInterest(feature: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    if (!INTEGRATIONS.some((i) => i.key === feature)) throw new ActionError("Integração desconhecida.");
    const db = await getDb();
    const [exists] = await db
      .select({ id: featureInterest.id })
      .from(featureInterest)
      .where(and(eq(featureInterest.organizationId, ctx.organization.id), eq(featureInterest.feature, feature)));
    if (!exists) await db.insert(featureInterest).values({ organizationId: ctx.organization.id, userId: ctx.user.id, feature });
    return undefined;
  }, "Pronto! Você será avisado quando estiver disponível.");
}

export async function requestPlanChange(plan: string, notes?: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.billing");
    const parsed = z.enum(["solo", "barbearia", "premium"]).safeParse(plan);
    if (!parsed.success) throw new ActionError("Plano inválido.");
    const db = await getDb();
    const [pending] = await db
      .select({ id: planChangeRequests.id })
      .from(planChangeRequests)
      .where(and(eq(planChangeRequests.organizationId, ctx.organization.id), eq(planChangeRequests.status, "pending")));
    if (pending) throw new ActionError("Já existe um pedido de mudança de plano em análise.");
    await db.insert(planChangeRequests).values({ organizationId: ctx.organization.id, requestedPlan: parsed.data, requestedBy: ctx.user.id, notes: notes?.slice(0, 500) || null });
    const admins = await db.select({ email: users.email }).from(platformAdmins).innerJoin(users, eq(users.id, platformAdmins.userId));
    const base = await getBaseUrl();
    for (const a of admins) {
      await sendEmail({
        to: a.email,
        subject: `Pedido de mudança de plano — ${ctx.organization.name}`,
        template: "plan_change_request",
        paragraphs: [`${ctx.organization.name} pediu para mudar para o plano ${saasPlanLabels[parsed.data]}.`, notes ? `Observação: ${notes}` : ""].filter(Boolean),
        action: { label: "Abrir painel da plataforma", url: `${base}/plataforma` },
      });
    }
    return undefined;
  }, "Pedido enviado! Entraremos em contato para concluir a mudança.");
}

export async function runMaintenanceNow(): Promise<ActionResult<{ subscriptions: number; expenses: number; expiredCards: number; notices: number }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const db = await getDb();
    await db.update(organizationSettings).set({ lastMaintenanceAt: null }).where(eq(organizationSettings.organizationId, ctx.organization.id));
    const r = await runMaintenance(ctx.organization.id);
    return r;
  }, "Rotinas executadas.");
}

/** Exclui a barbearia (somente o dono, digitando o nome). Os dados ficam inacessíveis. */
export async function deleteOrganization(confirmName: string): Promise<ActionResult<WithRedirect>> {
  const result = await runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    if (!ctx.isOwner) throw new ActionError("Somente o dono da barbearia pode excluí-la.");
    if (confirmName.trim() !== ctx.organization.name.trim()) throw new ActionError("Digite o nome da barbearia exatamente como aparece.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx
        .update(organizations)
        .set({ deletedAt: new Date(), slug: `excluida-${ctx.organization.id.slice(0, 8)}-${ctx.organization.slug}`.slice(0, 60) })
        .where(and(eq(organizations.id, ctx.organization.id), isNull(organizations.deletedAt)));
      await tx.update(memberships).set({ status: "disabled" }).where(eq(memberships.organizationId, ctx.organization.id));
      await audit(tx, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "organization", entityId: ctx.organization.id, action: "deleted" });
    });
    return undefined;
  });
  if (!result.ok) return result;
  return { ok: true, data: { redirectTo: "/entrar?erro=barbearia-excluida" } };
}

/** Baixa todos os dados da barbearia em planilhas (ZIP). */
export async function exportOrganizationData(): Promise<Response> {
  const ctx = await requireActionContext("settings.organization", { read: true });
  return exportOrganizationZip(ctx);
}
