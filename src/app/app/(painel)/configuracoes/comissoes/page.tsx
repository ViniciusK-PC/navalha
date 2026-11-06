import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { centsToInput } from "@/shared/format";
import { CommissionSettingsForm } from "@/web/features/settings/components/rules-forms";

export const metadata: Metadata = { title: "Comissões · Configurações" };

export default async function CommissionSettingsPage() {
  const ctx = await requireAppContext({ permission: "settings.organization" });
  const s = ctx.settings;
  return (
    <CommissionSettingsForm
      initial={{
        commissionBase: s.commissionBase,
        tipsToBarber: s.tipsToBarber,
        subscriptionCommissionMode: s.subscriptionCommissionMode,
        subscriptionCommissionValue: s.subscriptionCommissionMode === "fixed" ? centsToInput(s.subscriptionCommissionValue) : String(s.subscriptionCommissionValue),
      }}
    />
  );
}
