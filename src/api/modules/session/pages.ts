import type { AppContext } from "@/api/lib/auth/context";
import { getAppContext, isClientUser } from "@/api/lib/auth/context";
import { getSessionUser, type SessionUser } from "@/api/lib/auth/session";
import { getPortalContext, type PortalContext } from "@/api/modules/portal/context";

/** Usuário sem os campos sensíveis (nunca sai da API com o hash da senha). */
export type PublicUser = Omit<SessionUser, "passwordHash">;
export type PublicAppContext = Omit<AppContext, "user"> & { user: PublicUser };
export type PublicPortalContext = Omit<PortalContext, "user"> & { user: PublicUser };

function publicUser(user: SessionUser): PublicUser {
  const { passwordHash: _hash, ...rest } = user;
  return rest;
}

/** Quem está logado e em qual barbearia (painel). As telas usam isto para decidir redirecionamentos. */
export async function getSessionState(): Promise<{
  user: PublicUser | null;
  context: PublicAppContext | null;
  isClient: boolean;
}> {
  const user = await getSessionUser();
  if (!user) return { user: null, context: null, isClient: false };
  const ctx = await getAppContext();
  if (!ctx) return { user: publicUser(user), context: null, isClient: await isClientUser(user.id) };
  return { user: publicUser(user), context: { ...ctx, user: publicUser(ctx.user) }, isClient: false };
}

/** Quem está logado e a ficha de cliente dele (portal do cliente). */
export async function getPortalState(): Promise<{ user: PublicUser | null; context: PublicPortalContext | null }> {
  const user = await getSessionUser();
  if (!user) return { user: null, context: null };
  const ctx = await getPortalContext();
  return { user: publicUser(user), context: ctx ? { ...ctx, user: publicUser(ctx.user) } : null };
}
