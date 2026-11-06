import { StatusBadge } from "@/web/components/common/status-badge";
import { roleLabels } from "@/shared/i18n/pt-BR";
import type { AccessInfo } from "@/api/modules/team/queries";

export function AccessBadge({ access }: { access: AccessInfo }) {
  if (access.kind === "member") {
    if (access.status === "disabled") return <StatusBadge>Acesso desativado</StatusBadge>;
    return (
      <StatusBadge tone={access.role === "admin" ? "gold" : "info"}>
        {access.isOwner ? "Dono" : roleLabels[access.role]}
      </StatusBadge>
    );
  }
  if (access.kind === "invited") return <StatusBadge tone="warning">Convite pendente</StatusBadge>;
  return <StatusBadge>Sem acesso ao sistema</StatusBadge>;
}
