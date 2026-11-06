import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { organizationSettings, services } from "@/api/db/schema";
import { parseCurrencyToCents } from "@/shared/format";

const schema = z.object({
  enabled: z.boolean(),
  stampsRequired: z.coerce.number().int().min(2, "Mínimo 2 selos.").max(30, "Máximo 30 selos."),
  minAmount: z.string().optional(),
  rewardServiceId: z.string().uuid().nullable(),
  validityMonths: z.coerce.number().int().min(1).max(36),
});

export async function saveLoyaltySettings(input: z.input<typeof schema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("loyalty.manage");
    const data = parseInput(schema, input);
    const db = await getDb();
    if (data.rewardServiceId) {
      const [s] = await db
        .select({ id: services.id })
        .from(services)
        .where(and(eq(services.id, data.rewardServiceId), eq(services.organizationId, ctx.organization.id), isNull(services.deletedAt)));
      if (!s) throw new ActionError("Serviço da recompensa inválido.");
    }
    await db.transaction(async (tx) => {
      await tx
        .update(organizationSettings)
        .set({
          loyaltyEnabled: data.enabled,
          loyaltyStampsRequired: data.stampsRequired,
          loyaltyMinAmountCents: data.minAmount ? parseCurrencyToCents(data.minAmount) : 0,
          loyaltyRewardType: "free_service",
          loyaltyRewardServiceId: data.rewardServiceId,
          loyaltyValidityMonths: data.validityMonths,
        })
        .where(eq(organizationSettings.organizationId, ctx.organization.id));
      await audit(tx, { organizationId: ctx.organization.id, actorId: ctx.user.id, entityType: "settings", action: "loyalty_updated", metadata: data });
    });
    return undefined;
  }, input.enabled ? "Cartão fidelidade ativado." : "Configurações salvas.");
}
