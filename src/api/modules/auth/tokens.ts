import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/api/db";
import { authTokens, users } from "@/api/db/schema";
import { generateToken, hashToken } from "@/api/lib/auth/crypto";
import { sendEmail } from "@/api/lib/email/send";
import { getBaseUrl } from "@/api/lib/url";

type TokenType = "email_verification" | "password_reset";

const TTL_MS: Record<TokenType, number> = {
  email_verification: 24 * 60 * 60 * 1000,
  password_reset: 60 * 60 * 1000,
};

async function issueToken(userId: string, type: TokenType): Promise<string> {
  const db = await getDb();
  const token = generateToken();
  await db.insert(authTokens).values({
    userId,
    type,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + TTL_MS[type]),
  });
  return token;
}

/** Valida e consome o token; devolve o id do usuário ou null. */
export async function consumeToken(token: string, type: TokenType): Promise<string | null> {
  const db = await getDb();
  const [row] = await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(token)),
        eq(authTokens.type, type),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: authTokens.userId });
  return row?.userId ?? null;
}

export async function sendVerificationEmail(user: typeof users.$inferSelect): Promise<void> {
  const token = await issueToken(user.id, "email_verification");
  const url = `${await getBaseUrl()}/confirmar-email?token=${token}`;
  await sendEmail({
    to: user.email,
    subject: "Confirme seu e-mail no Navalha",
    template: "email_verification",
    paragraphs: [
      `Olá, ${user.fullName.split(" ")[0]}!`,
      "Falta só um passo para começar a usar o Navalha. Clique no botão abaixo para confirmar seu e-mail.",
    ],
    action: { label: "Confirmar meu e-mail", url },
    footer: "O link vale por 24 horas. Se você não criou uma conta, ignore este e-mail.",
  });
}

export async function sendPasswordResetEmail(user: typeof users.$inferSelect): Promise<void> {
  const token = await issueToken(user.id, "password_reset");
  const url = `${await getBaseUrl()}/redefinir-senha?token=${token}`;
  await sendEmail({
    to: user.email,
    subject: "Redefinição de senha do Navalha",
    template: "password_reset",
    paragraphs: [
      `Olá, ${user.fullName.split(" ")[0]}!`,
      "Recebemos um pedido para redefinir a senha da sua conta. Clique no botão abaixo para criar uma nova senha.",
    ],
    action: { label: "Criar nova senha", url },
    footer: "O link vale por 1 hora. Se não foi você, ignore este e-mail — sua senha continua a mesma.",
  });
}
