import { Cake, Crown, Hourglass, Sparkles, UserX, Ban } from "lucide-react";
import { StatusBadge } from "@/web/components/common/status-badge";

export function ClientBadges({
  isSubscriber,
  returnDue,
  missing,
  firstVisit,
  blocked,
  birthdayThisWeek,
}: {
  isSubscriber?: boolean;
  returnDue?: boolean;
  missing?: boolean;
  firstVisit?: boolean;
  blocked?: boolean;
  birthdayThisWeek?: boolean;
}) {
  return (
    <>
      {isSubscriber && (
        <StatusBadge tone="gold">
          <Crown className="size-3" /> Assinante
        </StatusBadge>
      )}
      {firstVisit && (
        <StatusBadge tone="info">
          <Sparkles className="size-3" /> Primeira visita
        </StatusBadge>
      )}
      {returnDue && !missing && (
        <StatusBadge tone="warning">
          <Hourglass className="size-3" /> Para retorno
        </StatusBadge>
      )}
      {missing && (
        <StatusBadge tone="danger">
          <UserX className="size-3" /> Sumido
        </StatusBadge>
      )}
      {blocked && (
        <StatusBadge>
          <Ban className="size-3" /> Bloqueado
        </StatusBadge>
      )}
      {birthdayThisWeek && (
        <StatusBadge tone="violet">
          <Cake className="size-3" /> Aniversário
        </StatusBadge>
      )}
    </>
  );
}

/** Aniversário nos próximos 7 dias (ou hoje). */
export function isBirthdaySoon(birthDate: string | null, now = new Date()): boolean {
  if (!birthDate) return false;
  const [, m, d] = birthDate.split("-").map(Number);
  for (let i = 0; i < 7; i++) {
    const day = new Date(now.getTime() + i * 86_400_000);
    const local = day.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).split("-").map(Number);
    if (local[1] === m && local[2] === d) return true;
  }
  return false;
}
