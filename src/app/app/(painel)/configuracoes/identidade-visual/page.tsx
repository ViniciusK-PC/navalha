import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { BrandingForm } from "@/web/features/settings/components/branding-form";

export const metadata: Metadata = { title: "Identidade visual · Configurações" };

export default async function BrandingPage() {
  const ctx = await requireAppContext({ permission: "settings.organization" });
  const o = ctx.organization;
  return <BrandingForm initial={{ name: o.name, logoUrl: o.logoUrl, coverUrl: o.coverUrl, accentColor: o.accentColor }} />;
}
