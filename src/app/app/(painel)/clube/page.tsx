import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { ClubView } from "@/web/features/club/components/club-view";

export const metadata: Metadata = { title: "Clube de assinatura" };

export default async function ClubPage() {
  const ctx = await requireAppContext({ permission: "club.view" });
  const { data, chargeTemplate } = await apiServer.club.getClubPage();
  return (
    <ClubView
      data={data}
      canManage={can(ctx.role, "club.manage")}
      canSell={can(ctx.role, "club.sell")}
      chargeTemplate={chargeTemplate}
      organizationName={ctx.organization.name}
    />
  );
}
