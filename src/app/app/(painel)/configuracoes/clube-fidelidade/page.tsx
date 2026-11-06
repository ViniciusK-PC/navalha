import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { ClubLoyaltySettingsForm } from "@/web/features/settings/components/rules-forms";

export const metadata: Metadata = { title: "Clube e fidelidade · Configurações" };

export default async function ClubLoyaltySettingsPage() {
  const ctx = await requireAppContext({ permission: "settings.organization" });
  return (
    <ClubLoyaltySettingsForm
      loyaltyEnabled={ctx.settings.loyaltyEnabled}
      initial={{ clubToleranceDays: ctx.settings.clubToleranceDays, defaultReturnDays: ctx.settings.defaultReturnDays }}
    />
  );
}
