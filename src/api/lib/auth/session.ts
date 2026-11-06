import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/api/db";
import { deleteCookie, getCookie, getHeader, memoize, setCookie } from "@/api/http/request-context";
import { sessions, users } from "@/api/db/schema";
import { generateToken, hashToken } from "@/api/lib/auth/crypto";

export const SESSION_COOKIE = "navalha_session";
const SESSION_DAYS = 30;

export type SessionUser = typeof users.$inferSelect;

/** Cria a sessão e grava o cookie (enviado na resposta da API). */
export async function createSession(userId: string): Promise<void> {
  const db = await getDb();
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const userAgent = getHeader("user-agent")?.slice(0, 300) ?? null;

  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt, userAgent });

  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

/** Usuário da sessão atual (uma consulta por requisição). */
export function getSessionUser(): Promise<SessionUser | null> {
  return memoize("session-user", async () => {
    const token = getCookie(SESSION_COOKIE);
    if (!token) return null;

    const db = await getDb();
    const [row] = await db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date())))
      .limit(1);

    return row?.user ?? null;
  });
}

export async function destroySession(): Promise<void> {
  const token = getCookie(SESSION_COOKIE);
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  }
  deleteCookie(SESSION_COOKIE);
}

/** Encerra todas as sessões do usuário (ex.: após redefinir a senha). */
export async function destroyAllSessions(userId: string): Promise<void> {
  const db = await getDb();
  await db.delete(sessions).where(eq(sessions.userId, userId));
}
