import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { PublicAppContext, PublicPortalContext, PublicUser } from "@/api/modules/session/pages";
import { can, type Permission } from "@/shared/permissions";
import { apiServer } from "@/web/api/server";

/**
 * Sessão para as páginas (servidor do Next). Pergunta à API quem está logado e aplica
 * os redirecionamentos das telas — a API só responde com dados.
 */
export type AppContext = PublicAppContext;
export type PortalContext = PublicPortalContext;
export type SessionUser = PublicUser;

const loadSession = cache(() => apiServer.session.getSessionState());
const loadPortal = cache(() => apiServer.session.getPortalState());

/** Contexto do painel (barbearia atual) ou null se não houver login/barbearia. */
export async function getAppContext(): Promise<AppContext | null> {
  return (await loadSession()).context;
}

/** Para páginas do painel: exige login, barbearia, onboarding concluído e (opcional) permissão. */
export async function requireAppContext(
  options: { permission?: Permission; allowIncompleteOnboarding?: boolean } = {},
): Promise<AppContext> {
  const session = await loadSession();
  if (!session.user) redirect("/entrar");
  const ctx = session.context;
  if (!ctx) redirect(session.isClient ? "/cliente" : "/entrar?erro=sem-barbearia");

  if (!options.allowIncompleteOnboarding && !ctx.organization.onboardingCompletedAt && ctx.role === "admin") {
    redirect("/app/onboarding");
  }
  if (options.permission && !can(ctx.role, options.permission)) {
    redirect("/app?erro=permissao");
  }
  return ctx;
}

/** Usuário logado (qualquer tipo de conta) ou null. */
export async function getSessionUser(): Promise<SessionUser | null> {
  return (await loadSession()).user;
}

/** Portal do cliente: contexto atual ou null. */
export async function getPortalContext(): Promise<PortalContext | null> {
  return (await loadPortal()).context;
}

/** Para páginas do portal do cliente (/cliente). */
export async function requirePortalContext(): Promise<PortalContext> {
  const state = await loadPortal();
  if (!state.user) redirect("/entrar?redirect=/cliente");
  if (!state.context) redirect("/app");
  return state.context;
}
