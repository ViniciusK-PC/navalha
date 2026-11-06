import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { reviews } from "@/api/db/schema";

/** Exibir (ou não) a avaliação na página de agendamento. Só a administração decide. */
export async function setReviewPublic(id: string, isPublic: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const db = await getDb();
    const [r] = await db
      .update(reviews)
      .set({ isPublic })
      .where(and(eq(reviews.id, id), eq(reviews.organizationId, ctx.organization.id)))
      .returning({ id: reviews.id });
    if (!r) throw new ActionError("Avaliação não encontrada.");
    return undefined;
  }, isPublic ? "A avaliação vai aparecer na sua página de agendamento." : "A avaliação não aparece mais na página.");
}

const noteSchema = z.object({ id: z.string().uuid(), note: z.string().trim().max(1000) });

/** Tratativa: anotação interna sobre a avaliação (ex.: "liguei e ofereci um retoque"). */
export async function saveReviewNote(input: z.input<typeof noteSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("reviews.view");
    const data = parseInput(noteSchema, input);
    const db = await getDb();
    const [r] = await db
      .update(reviews)
      .set({ internalNote: data.note || null })
      .where(and(eq(reviews.id, data.id), eq(reviews.organizationId, ctx.organization.id)))
      .returning({ id: reviews.id });
    if (!r) throw new ActionError("Avaliação não encontrada.");
    return undefined;
  }, "Tratativa salva.");
}
