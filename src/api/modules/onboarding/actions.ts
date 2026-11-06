import { and, count, eq, isNull, sql } from "drizzle-orm";
import type { WithRedirect } from "@/shared/action-result";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import {
  openingHours,
  organizations,
  organizationSettings,
  paymentMethods,
  serviceCategories,
  services,
  staffMembers,
} from "@/api/db/schema";
import { parseCurrencyToCents } from "@/shared/format";
import { saveUpload } from "@/api/lib/uploads";
import { getBaseUrl } from "@/api/lib/url";
import { normalizeWhatsapp, onlyDigits } from "@/shared/validators";
import { isSlugAvailable } from "@/api/modules/organizations/create-organization";
import { STAFF_COLORS } from "@/shared/organization-defaults";
import { weekToRows } from "@/shared/schemas/hours";
import { createInvitation, createStaff, sendInvitationEmail } from "@/api/modules/team/server";
import {
  businessStepSchema,
  hoursStepSchema,
  paymentsStepSchema,
  servicesStepSchema,
  slugSchema,
  teamStepSchema,
  type BusinessStepInput,
  type HoursStepInput,
  type PaymentsStepInput,
  type ServicesStepInput,
  type TeamStepInput,
} from "@/shared/schemas/onboarding";

async function adminContext() {
  return requireActionContext("settings.organization");
}

/** Avança o passo salvo (nunca volta). */
async function advanceTo(organizationId: string, step: number) {
  const db = await getDb();
  await db
    .update(organizations)
    .set({ onboardingStep: sql`greatest(${organizations.onboardingStep}, ${step})` })
    .where(eq(organizations.id, organizationId));
}

export async function checkSlug(slug: string): Promise<{ available: boolean; error?: string }> {
  const ctx = await adminContext();
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) return { available: false, error: parsed.error.issues[0].message };
  const db = await getDb();
  const available = await db.transaction((tx) => isSlugAvailable(tx, parsed.data, ctx.organization.id));
  return { available, error: available ? undefined : "Este link já está em uso. Escolha outro." };
}

export async function saveBusinessStep(input: BusinessStepInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await adminContext();
    const data = parseInput(businessStepSchema, input);
    const db = await getDb();
    await db.transaction(async (tx) => {
      if (!(await isSlugAvailable(tx, data.slug, ctx.organization.id))) {
        throw new ActionError("Este link já está em uso.", { slug: "Este link já está em uso. Escolha outro." });
      }
      await tx
        .update(organizations)
        .set({
          name: data.name,
          whatsapp: normalizeWhatsapp(data.whatsapp),
          cep: data.cep ? onlyDigits(data.cep) : null,
          street: data.street || null,
          number: data.number || null,
          district: data.district || null,
          city: data.city,
          state: data.state,
          slug: data.slug,
        })
        .where(eq(organizations.id, ctx.organization.id));
    });
    await advanceTo(ctx.organization.id, 2);
    return undefined;
  });
}

export async function uploadOrganizationLogo(formData: FormData): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const ctx = await adminContext();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ActionError("Selecione uma imagem.");
    const url = await saveUpload(file, { folder: `barbearias/${ctx.organization.id}`, kind: "image" });
    const db = await getDb();
    await db.update(organizations).set({ logoUrl: url }).where(eq(organizations.id, ctx.organization.id));
    return { url };
  }, "Logo atualizado.");
}

export async function saveHoursStep(input: HoursStepInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await adminContext();
    const data = parseInput(hoursStepSchema, input);
    const rows = weekToRows(data.days);
    if (rows.length === 0) throw new ActionError("A barbearia precisa abrir pelo menos um dia na semana.");

    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx.delete(openingHours).where(eq(openingHours.organizationId, ctx.organization.id));
      await tx.insert(openingHours).values(rows.map((r) => ({ ...r, organizationId: ctx.organization.id })));
      await tx
        .update(organizationSettings)
        .set({ operationMode: data.operationMode })
        .where(eq(organizationSettings.organizationId, ctx.organization.id));
    });
    await advanceTo(ctx.organization.id, 3);
    return undefined;
  });
}

export async function saveServicesStep(input: ServicesStepInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await adminContext();
    const data = parseInput(servicesStepSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();

    await db.transaction(async (tx) => {
      const [{ value: existing }] = await tx
        .select({ value: count() })
        .from(services)
        .where(and(eq(services.organizationId, orgId), isNull(services.deletedAt)));
      if (existing > 0) return; // já cadastrou: edição continua na página Serviços

      const enabled = data.services.filter((s) => s.enabled);
      if (enabled.length === 0) return;

      const categories = await tx.select().from(serviceCategories).where(eq(serviceCategories.organizationId, orgId));
      const byName = new Map(categories.map((c) => [c.name, c.id]));

      await tx.insert(services).values(
        enabled.map((s, i) => {
          const priceCents = parseCurrencyToCents(s.price);
          if (priceCents <= 0) throw new ActionError(`Informe o preço de "${s.name}".`);
          return {
            organizationId: orgId,
            categoryId: byName.get(s.category) ?? null,
            name: s.name,
            durationMin: s.durationMin,
            priceCents,
            sortOrder: i,
          };
        }),
      );
    });

    await advanceTo(orgId, 4);
    return undefined;
  });
}

export async function saveTeamStep(input: TeamStepInput): Promise<ActionResult<{ invited: number }>> {
  return runAction(async () => {
    const ctx = await adminContext();
    const data = parseInput(teamStepSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    const baseUrl = await getBaseUrl();
    const pendingInvites: { email: string; token: string }[] = [];

    await db.transaction(async (tx) => {
      const existingStaff = await tx
        .select({ id: staffMembers.id, userId: staffMembers.userId })
        .from(staffMembers)
        .where(and(eq(staffMembers.organizationId, orgId), isNull(staffMembers.deletedAt)));

      const ownerHasStaff = existingStaff.some((s) => s.userId === ctx.user.id);
      if (data.ownerIsBarber && !ownerHasStaff) {
        await createStaff(tx, orgId, {
          fullName: ctx.user.fullName,
          email: ctx.user.email,
          phone: ctx.user.phone,
          userId: ctx.user.id,
          isBarber: true,
          roleTitle: "Barbeiro e proprietário",
          calendarColor: STAFF_COLORS[0],
          commissionServicePercent: Number(data.ownerCommission),
        });
      }

      for (const member of data.members) {
        const staff = await createStaff(tx, orgId, {
          fullName: member.fullName,
          email: member.email || null,
          isBarber: true,
          calendarColor: member.color,
          commissionServicePercent: Number(member.commission),
        });
        if (member.email) {
          const token = await createInvitation(tx, {
            organizationId: orgId,
            email: member.email,
            role: "barber",
            staffMemberId: staff.id,
            invitedBy: ctx.user.id,
          });
          pendingInvites.push({ email: member.email, token });
        }
      }

      if (data.members.length > 0) {
        await audit(tx, {
          organizationId: orgId,
          actorId: ctx.user.id,
          entityType: "staff",
          action: "onboarding_team_created",
          metadata: { members: data.members.length, invited: pendingInvites.length },
        });
      }
    });

    // E-mails só depois da transação (com uma única conexão, consultas fora dela travariam esperando).
    for (const invite of pendingInvites) {
      await sendInvitationEmail({
        organizationName: ctx.organization.name,
        email: invite.email,
        role: "barber",
        token: invite.token,
        baseUrl,
        inviterName: ctx.user.fullName,
      });
    }

    await advanceTo(orgId, 5);
    return { invited: pendingInvites.length };
  });
}

export async function savePaymentsStep(input: PaymentsStepInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await adminContext();
    const data = parseInput(paymentsStepSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();

    await db.transaction(async (tx) => {
      for (const m of data.methods) {
        await tx
          .update(paymentMethods)
          .set({ feePercent: Number(m.feePercent), isActive: m.isActive })
          .where(and(eq(paymentMethods.id, m.id), eq(paymentMethods.organizationId, orgId)));
      }
      await tx
        .update(organizationSettings)
        .set({
          pixKeyType: data.pixKey ? data.pixKeyType || null : null,
          pixKey: data.pixKey || null,
          pixBeneficiaryName: data.pixKey ? data.pixBeneficiaryName || null : null,
          pixCity: data.pixKey ? data.pixCity || null : null,
        })
        .where(eq(organizationSettings.organizationId, orgId));
    });

    await advanceTo(orgId, 6);
    return undefined;
  });
}

export async function skipStep(step: number): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await adminContext();
    if (step < 3 || step > 5) throw new ActionError("Este passo não pode ser pulado.");
    await advanceTo(ctx.organization.id, step + 1);
    return undefined;
  });
}

export async function completeOnboarding(): Promise<ActionResult<WithRedirect>> {
  return runAction(async () => {
    const ctx = await adminContext();
    const db = await getDb();
    await db
      .update(organizations)
      .set({ onboardingCompletedAt: new Date(), onboardingStep: 6 })
      .where(eq(organizations.id, ctx.organization.id));
    return { redirectTo: "/app?bem-vindo=1" };
  });
}
