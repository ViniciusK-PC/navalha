import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { formatCurrency, formatDate } from "@/shared/format";
import { StampCard } from "@/web/features/loyalty/components/loyalty-view";
import { requirePortalContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";

export const metadata: Metadata = { title: "Fidelidade" };

const txLabels: Record<string, string> = { earn: "Selo ganho", redeem: "Recompensa usada", expire: "Selos vencidos", reversal: "Selo estornado" };

export default async function PortalLoyaltyPage() {
  const ctx = await requirePortalContext();
  const s = ctx.settings;
  if (!s.loyaltyEnabled) {
    return (
      <div className="grid gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Fidelidade</h1>
        <p className="text-sm text-muted-foreground">Esta barbearia ainda não tem cartão fidelidade.</p>
      </div>
    );
  }
  const data = await apiServer.portal.getPortalLoyaltyPage();
  let reward = "";
  if (s.loyaltyRewardType === "free_service" && s.loyaltyRewardServiceId) {
    reward = `1 ${data.rewardServiceName ?? "serviço"} grátis`;
  } else if (s.loyaltyRewardType === "discount_amount") reward = `${formatCurrency(s.loyaltyRewardValue)} de desconto`;
  else reward = `${s.loyaltyRewardValue}% de desconto`;
  const missing = Math.max(0, s.loyaltyStampsRequired - data.stamps);

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Cartão fidelidade</h1>
      <Card>
        <CardContent className="grid gap-3 p-5">
          <StampCard stamps={data.stamps} required={s.loyaltyStampsRequired} rewards={data.rewards} />
          <p className="text-sm">
            {data.rewards > 0 ? (
              <b>Você tem {data.rewards} recompensa(s) para usar: {reward}! Avise no balcão.</b>
            ) : (
              <>
                Faltam <b>{missing}</b> selo(s) para ganhar {reward}.
              </>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            Cada atendimento{s.loyaltyMinAmountCents ? ` a partir de ${formatCurrency(s.loyaltyMinAmountCents)}` : ""} vale 1 selo. Os selos valem por {s.loyaltyValidityMonths} meses sem visitas.
          </p>
        </CardContent>
      </Card>
      {data.history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Movimentação</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {data.history.map((h) => (
                <li key={h.id} className="flex justify-between py-2">
                  <span>{txLabels[h.type] ?? h.type}</span>
                  <span className="text-muted-foreground">{formatDate(h.createdAt)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
