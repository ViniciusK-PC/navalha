import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { PlanSection } from "@/web/features/settings/components/account-sections";

export const metadata: Metadata = { title: "Assinatura Navalha · Configurações" };

export default async function SaasSubscriptionPage() {
  await requireAppContext({ permission: "settings.billing" });
  const sub = await apiServer.settings.getSubscriptionPage();
  return (
    <PlanSection
      current={sub.plan}
      status={sub.status}
      trialEndsAt={sub.trialEndsAt}
      activeStaff={sub.activeStaff}
      pendingRequest={sub.pendingRequest}
    />
  );
}
