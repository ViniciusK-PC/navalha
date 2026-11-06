import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { IntegrationsGrid } from "@/web/features/settings/components/account-sections";

export const metadata: Metadata = { title: "Integrações · Configurações" };

export default async function IntegrationsPage() {
  await requireAppContext({ permission: "settings.organization" });
  const { interested } = await apiServer.settings.getIntegrationsPage();
  return <IntegrationsGrid interested={interested} />;
}
