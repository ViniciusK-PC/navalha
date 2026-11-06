import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { LoyaltyView } from "@/web/features/loyalty/components/loyalty-view";

export const metadata: Metadata = { title: "Fidelidade" };

export default async function LoyaltyPage() {
  const ctx = await requireAppContext({ permission: "loyalty.view" });
  const data = await apiServer.loyalty.getLoyaltyPage();
  const s = ctx.settings;

  return (
    <LoyaltyView
      settings={{
        enabled: s.loyaltyEnabled,
        stampsRequired: s.loyaltyStampsRequired,
        minAmountCents: s.loyaltyMinAmountCents,
        rewardServiceId: s.loyaltyRewardServiceId,
        validityMonths: s.loyaltyValidityMonths,
      }}
      services={data.services}
      cards={data.cards}
      history={data.history}
      canManage={can(ctx.role, "loyalty.manage")}
      template={data.template}
      organizationName={ctx.organization.name}
      bookingUrl={data.bookingUrl}
    />
  );
}
