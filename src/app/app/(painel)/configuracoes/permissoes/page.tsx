import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { PermissionSettingsForm } from "@/web/features/settings/components/rules-forms";

export const metadata: Metadata = { title: "Equipe e permissões · Configurações" };

export default async function PermissionSettingsPage() {
  const ctx = await requireAppContext({ permission: "team.manage" });
  const s = ctx.settings;
  return (
    <PermissionSettingsForm
      initial={{
        barbersSeeClientPhone: s.barbersSeeClientPhone,
        barbersCanCheckout: s.barbersCanCheckout,
        barbersCanBlockTime: s.barbersCanBlockTime,
        barbersSeeTotalRevenue: s.barbersSeeTotalRevenue,
      }}
    />
  );
}
