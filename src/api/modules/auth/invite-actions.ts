import { eq } from "drizzle-orm";
import { ActionError, isUniqueViolation, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { hashPassword } from "@/api/lib/auth/crypto";
import { createSession, getSessionUser } from "@/api/lib/auth/session";
import { getDb } from "@/api/db";
import { users } from "@/api/db/schema";
import { applyInvitation, findInvitation } from "@/api/modules/auth/invite";
import type { WithRedirect } from "@/shared/action-result";
import { acceptInviteSchema, type AcceptInviteInput } from "@/shared/schemas/auth";

/** Usuário já logado aceita o convite. */
export async function acceptInvitation(token: string): Promise<ActionResult<WithRedirect>> {
  const result = await runAction(async () => {
    const user = await getSessionUser();
    if (!user) throw new ActionError("Entre na sua conta para aceitar o convite.");
    const found = await findInvitation(token);
    if (!found) throw new ActionError("Este convite expirou ou já foi usado.");
    if (found.invitation.email !== user.email) {
      throw new ActionError(`Este convite foi enviado para ${found.invitation.email}. Entre com esse e-mail.`);
    }
    const db = await getDb();
    await db.transaction((tx) => applyInvitation(tx, found.invitation, user.id));
    return undefined;
  });
  if (!result.ok) return result;
  return { ok: true, data: { redirectTo: "/app" } };
}

/** Pessoa sem conta cria a senha pelo link do convite. */
export async function acceptInvitationWithNewAccount(input: AcceptInviteInput): Promise<ActionResult<WithRedirect>> {
  const result = await runAction(async () => {
    const data = parseInput(acceptInviteSchema, input);
    const found = await findInvitation(data.token);
    if (!found) throw new ActionError("Este convite expirou ou já foi usado.");

    const db = await getDb();
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, found.invitation.email));
    if (existing) throw new ActionError("Já existe uma conta com este e-mail. Entre com sua senha para aceitar o convite.");

    const passwordHash = await hashPassword(data.password);
    let userId: string;
    try {
      userId = await db.transaction(async (tx) => {
        // O link chegou ao e-mail (ou foi entregue pelo dono): consideramos o e-mail confirmado.
        const [created] = await tx
          .insert(users)
          .values({
            email: found.invitation.email,
            passwordHash,
            fullName: data.fullName,
            emailVerifiedAt: new Date(),
          })
          .returning({ id: users.id });
        await applyInvitation(tx, found.invitation, created.id);
        return created.id;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ActionError("Já existe uma conta com este e-mail.");
      throw error;
    }
    await createSession(userId);
    return undefined;
  });
  if (!result.ok) return result;
  return { ok: true, data: { redirectTo: "/app" } };
}
