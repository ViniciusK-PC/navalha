import { ActionError } from "@/api/lib/actions";
import { requireActionContext } from "@/api/lib/auth/context";
import { getStaffDetail, listTeam } from "@/api/modules/team/queries";
import { can } from "@/shared/permissions";

/** Lista da equipe (os filtros de busca são aplicados na tela). */
export async function getTeamPage() {
  const ctx = await requireActionContext("team.view", { read: true });
  return listTeam(ctx.organization.id);
}

/** Ficha de um profissional. Barbeiro pode ver a própria; a equipe completa exige permissão. */
export async function getStaffPage(staffId: string) {
  const ctx = await requireActionContext(undefined, { read: true });
  const isSelf = ctx.staffMember?.id === staffId;
  if (!can(ctx.role, "team.view") && !isSelf) throw new ActionError("Você não tem permissão para fazer isso.", undefined, 403);
  if (!/^[0-9a-f-]{36}$/i.test(staffId)) return null;
  return getStaffDetail(ctx.organization.id, staffId);
}
