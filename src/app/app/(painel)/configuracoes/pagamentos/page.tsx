import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { PaymentSettingsForm } from "@/web/features/settings/components/rules-forms";

export const metadata: Metadata = { title: "Pagamentos · Configurações" };

export default async function PaymentSettingsPage() {
  const ctx = await requireAppContext({ permission: "settings.organization" });
  const s = ctx.settings;
  const { methods } = await apiServer.settings.getPaymentSettingsPage();
  return (
    <PaymentSettingsForm
      labels={Object.fromEntries(methods.map((m) => [m.id, m.label]))}
      initial={{
        methods: methods.map((m) => ({ id: m.id, feePercent: Number(m.feePercent), isActive: m.isActive })),
        pixKeyType: s.pixKeyType ?? "",
        pixKey: s.pixKey ?? "",
        pixBeneficiaryName: s.pixBeneficiaryName ?? "",
        pixCity: s.pixCity ?? "",
        requireOpenCash: s.requireOpenCash,
        maxDiscountPercentStaff: Number(s.maxDiscountPercentStaff),
      }}
    />
  );
}
