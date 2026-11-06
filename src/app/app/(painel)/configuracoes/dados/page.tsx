import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { DataPrivacy } from "@/web/features/settings/components/account-sections";

export const metadata: Metadata = { title: "Dados e privacidade · Configurações" };

export default async function DataPrivacyPage() {
  const ctx = await requireAppContext({ permission: "settings.organization" });
  return <DataPrivacy hasDemo={(await apiServer.settings.getDataPrivacyPage()).hasDemo} isOwner={ctx.isOwner} orgName={ctx.organization.name} />;
}
