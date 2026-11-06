import { eq } from "drizzle-orm";
import { ActionError, isUniqueViolation, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { hashPassword, verifyPassword } from "@/api/lib/auth/crypto";
import { createSession, destroyAllSessions, destroySession } from "@/api/lib/auth/session";
import { getDb } from "@/api/db";
import { users } from "@/api/db/schema";
import { getClientIp } from "@/api/http/request-context";
import { rateLimit, resetRateLimit } from "@/api/lib/rate-limit";
import type { WithRedirect } from "@/shared/action-result";
import { normalizeWhatsapp } from "@/shared/validators";
import { createOrganization } from "@/api/modules/organizations/create-organization";
import {
  emailOnlySchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type EmailOnlyInput,
  type ResetPasswordInput,
  type SignInInput,
  type SignUpInput,
} from "@/shared/schemas/auth";
import { consumeToken, sendPasswordResetEmail, sendVerificationEmail } from "@/api/modules/auth/tokens";

const clientIp = async () => getClientIp();

export async function signUp(input: SignUpInput): Promise<ActionResult<{ email: string }>> {
  return runAction(async () => {
    const data = parseInput(signUpSchema, input);
    if (!await rateLimit(`signup:${await clientIp()}`, 10, 60 * 60 * 1000)) {
      throw new ActionError("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
    }

    const db = await getDb();
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, data.email));
    if (existing) {
      throw new ActionError("Já existe uma conta com este e-mail.", {
        email: "Já existe uma conta com este e-mail. Entre ou recupere sua senha.",
      });
    }

    const whatsapp = normalizeWhatsapp(data.whatsapp);
    const passwordHash = await hashPassword(data.password);

    let user: typeof users.$inferSelect;
    try {
      user = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(users)
          .values({ email: data.email, passwordHash, fullName: data.fullName, phone: whatsapp })
          .returning();
        const org = await createOrganization(tx, {
          name: data.organizationName,
          whatsapp,
          ownerUserId: created.id,
        });
        await tx.update(users).set({ lastOrganizationId: org.id }).where(eq(users.id, created.id));
        return created;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ActionError("Já existe uma conta com este e-mail.", {
          email: "Já existe uma conta com este e-mail. Entre ou recupere sua senha.",
        });
      }
      throw error;
    }

    await sendVerificationEmail(user);
    return { email: user.email };
  });
}

export async function signIn(input: SignInInput): Promise<ActionResult<Partial<WithRedirect> & { unverified?: boolean }>> {
  const result = await runAction(async () => {
    const data = parseInput(signInSchema, input);
    const key = `signin:${data.email}`;
    if (!await rateLimit(key, 6, 10 * 60 * 1000) || !await rateLimit(`signin-ip:${await clientIp()}`, 30, 10 * 60 * 1000)) {
      throw new ActionError("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
    }

    const db = await getDb();
    const [user] = await db.select().from(users).where(eq(users.email, data.email));
    const valid = user ? await verifyPassword(data.password, user.passwordHash) : false;
    if (!user || !valid) throw new ActionError("E-mail ou senha incorretos.");
    if (!user.emailVerifiedAt) return { unverified: true };

    await resetRateLimit(key);
    await createSession(user.id);
    const redirectTo = data.redirectTo?.startsWith("/") && !data.redirectTo.startsWith("//") ? data.redirectTo : "/app";
    return { unverified: false, redirectTo };
  });

  if (result.ok && result.data.unverified) {
    return { ok: false, error: "Confirme seu e-mail antes de entrar.", fieldErrors: { unverified: "1" } };
  }
  return result;
}

export async function resendVerification(input: EmailOnlyInput): Promise<ActionResult> {
  return runAction(async () => {
    const { email } = parseInput(emailOnlySchema, input);
    if (!await rateLimit(`resend:${email}`, 1, 60 * 1000)) {
      throw new ActionError("Aguarde um minuto para reenviar o e-mail.");
    }
    const db = await getDb();
    const [user] = await db.select().from(users).where(eq(users.email, email));
    if (user && !user.emailVerifiedAt) await sendVerificationEmail(user);
    return undefined;
  }, "Se houver uma conta pendente com este e-mail, enviamos um novo link.");
}

export async function requestPasswordReset(input: EmailOnlyInput): Promise<ActionResult> {
  return runAction(async () => {
    const { email } = parseInput(emailOnlySchema, input);
    if (!await rateLimit(`reset:${email}`, 3, 15 * 60 * 1000)) {
      throw new ActionError("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
    }
    const db = await getDb();
    const [user] = await db.select().from(users).where(eq(users.email, email));
    if (user) await sendPasswordResetEmail(user);
    return undefined;
  }, "Se este e-mail estiver cadastrado, você receberá um link para redefinir sua senha.");
}

export async function resetPassword(input: ResetPasswordInput): Promise<ActionResult> {
  return runAction(async () => {
    const data = parseInput(resetPasswordSchema, input);
    const userId = await consumeToken(data.token, "password_reset");
    if (!userId) throw new ActionError("Este link expirou ou já foi usado. Peça um novo link.");

    const db = await getDb();
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(data.password), emailVerifiedAt: new Date() })
      .where(eq(users.id, userId));
    await destroyAllSessions(userId);
    return undefined;
  }, "Senha redefinida! Entre com a nova senha.");
}

/** Link do e-mail de confirmação: confirma o e-mail, faz login e leva para a configuração inicial. */
export async function confirmEmail(token: string): Promise<ActionResult<WithRedirect>> {
  return runAction(async () => {
    const userId = token ? await consumeToken(token, "email_verification") : null;
    if (!userId) throw new ActionError("Este link expirou ou já foi usado. Peça um novo link.");
    const db = await getDb();
    await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
    await createSession(userId);
    return { redirectTo: "/app" };
  });
}

export async function signOut(): Promise<ActionResult<WithRedirect>> {
  return runAction(async () => {
    await destroySession();
    return { redirectTo: "/entrar" };
  });
}
