import { getSessionUser } from "@/api/lib/auth/session";
import { isPlatformAdmin, listInterests, listOrganizations, listPlanRequests, organizationDetail, requirePlatformAction } from "@/api/modules/platform/server";

/** Quem está tentando abrir o painel da plataforma (as telas decidem o redirecionamento). */
export async function getPlatformAccess(): Promise<{ loggedIn: boolean; allowed: boolean; email: string | null }> {
  const user = await getSessionUser();
  if (!user) return { loggedIn: false, allowed: false, email: null };
  return { loggedIn: true, allowed: await isPlatformAdmin(user.id), email: user.email };
}

export async function getPlatformOrganizations(filters: { q?: string; plan?: string; status?: string }) {
  await requirePlatformAction();
  return listOrganizations(filters);
}

export async function getPlatformOrganization(organizationId: string) {
  await requirePlatformAction();
  if (!/^[0-9a-f-]{36}$/i.test(organizationId)) return null;
  return organizationDetail(organizationId);
}

export async function getPlatformPlanRequests() {
  await requirePlatformAction();
  return listPlanRequests();
}

export async function getPlatformInterests() {
  await requirePlatformAction();
  return listInterests();
}
