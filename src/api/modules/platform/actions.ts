import { eq } from "drizzle-orm";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { getDb } from "@/api/db";
import { planChangeRequests, saasSubscriptions } from "@/api/db/schema";
import { zonedDateTime } from "@/shared/time";
import { requirePlatformAction } from "@/api/modules/platform/server";

const subscriptionSchema = z.object({
  organizationId: z.string().uuid(),
  plan: z.enum(["trial", "solo", "barbearia", "premium"]),
  status: z.enum(["trialing", "active", "past_due", "cancelled"]),
  trialEndsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")),
});

export async function updateOrganizationSubscription(input: z.input<typeof subscriptionSchema>): Promise<ActionResult> {
  return runAction(async () => {
    await requirePlatformAction();
    const d = parseInput(subscriptionSchema, input);
    const db = await getDb();
    const values = { plan: d.plan, status: d.status, trialEndsAt: d.trialEndsAt ? zonedDateTime(d.trialEndsAt, "23:59") : null };
    await db
      .insert(saasSubscriptions)
      .values({ organizationId: d.organizationId, ...values })
      .onConflictDoUpdate({ target: saasSubscriptions.organizationId, set: values });
    return undefined;
  }, "Assinatura da barbearia atualizada.");
}

/** Conclui (aplica o plano pedido) ou descarta um pedido de mudança de plano. */
export async function resolvePlanRequest(id: string, decision: "handled" | "dismissed"): Promise<ActionResult> {
  return runAction(async () => {
    await requirePlatformAction();
    const db = await getDb();
    const [req] = await db.select().from(planChangeRequests).where(eq(planChangeRequests.id, id));
    if (!req) throw new ActionError("Pedido não encontrado.");
    if (req.status !== "pending") throw new ActionError("Este pedido já foi resolvido.");
    await db.transaction(async (tx) => {
      await tx.update(planChangeRequests).set({ status: decision }).where(eq(planChangeRequests.id, id));
      if (decision === "handled") {
        await tx
          .insert(saasSubscriptions)
          .values({ organizationId: req.organizationId, plan: req.requestedPlan, status: "active" })
          .onConflictDoUpdate({ target: saasSubscriptions.organizationId, set: { plan: req.requestedPlan, status: "active" } });
      }
    });
    return undefined;
  }, decision === "handled" ? "Plano aplicado." : "Pedido descartado.");
}
