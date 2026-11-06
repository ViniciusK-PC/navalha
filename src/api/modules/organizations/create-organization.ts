import "server-only";
import { eq, like } from "drizzle-orm";
import type { Tx } from "@/api/db";
import {
  memberships,
  messageTemplates,
  openingHours,
  organizations,
  organizationSettings,
  paymentMethods,
  saasSubscriptions,
  serviceCategories,
} from "@/api/db/schema";
import { slugify } from "@/shared/validators";
import {
  DEFAULT_MESSAGE_TEMPLATES,
  DEFAULT_OPENING_HOURS,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SERVICE_CATEGORIES,
} from "@/shared/organization-defaults";

const TRIAL_DAYS = 14;

/** Gera um link público único a partir do nome (ex.: "barbearia-do-ze", "barbearia-do-ze-2"). */
export async function uniqueSlug(tx: Tx, name: string, ignoreOrgId?: string): Promise<string> {
  const base = slugify(name) || "barbearia";
  const taken = await tx
    .select({ id: organizations.id, slug: organizations.slug })
    .from(organizations)
    .where(like(organizations.slug, `${base}%`));
  const used = new Set(taken.filter((r) => r.id !== ignoreOrgId).map((r) => r.slug));
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base}-${i}`;
    if (!used.has(candidate)) return candidate;
  }
}

/**
 * Cria a barbearia com tudo o que ela precisa para funcionar:
 * dono como administrador, configurações, horários, categorias, formas de pagamento,
 * modelos de mensagem e o teste grátis do Navalha. Deve rodar dentro de uma transação.
 */
export async function createOrganization(
  tx: Tx,
  input: { name: string; whatsapp: string | null; ownerUserId: string },
): Promise<{ id: string; slug: string }> {
  const slug = await uniqueSlug(tx, input.name);

  const [org] = await tx
    .insert(organizations)
    .values({ name: input.name, slug, whatsapp: input.whatsapp, createdBy: input.ownerUserId })
    .returning({ id: organizations.id, slug: organizations.slug });

  await tx.insert(organizationSettings).values({ organizationId: org.id });

  await tx.insert(memberships).values({
    organizationId: org.id,
    userId: input.ownerUserId,
    role: "admin",
    isOwner: true,
  });

  await tx
    .insert(openingHours)
    .values(DEFAULT_OPENING_HOURS.map((h) => ({ ...h, organizationId: org.id })));

  await tx
    .insert(serviceCategories)
    .values(DEFAULT_SERVICE_CATEGORIES.map((name, i) => ({ organizationId: org.id, name, sortOrder: i })));

  await tx.insert(paymentMethods).values(
    DEFAULT_PAYMENT_METHODS.map((m, i) => ({
      organizationId: org.id,
      kind: m.kind,
      label: m.label,
      feePercent: m.feePercent,
      sortOrder: i,
    })),
  );

  await tx
    .insert(messageTemplates)
    .values(DEFAULT_MESSAGE_TEMPLATES.map((t) => ({ ...t, organizationId: org.id, isDefault: true })));

  await tx.insert(saasSubscriptions).values({
    organizationId: org.id,
    plan: "trial",
    status: "trialing",
    trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000),
  });

  return org;
}

export async function isSlugAvailable(tx: Tx, slug: string, orgId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.slug, slug))
    .limit(1);
  return !row || row.id === orgId;
}
