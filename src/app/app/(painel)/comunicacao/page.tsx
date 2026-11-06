import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { CommunicationView } from "@/web/features/communication/components/communication-view";

export const metadata: Metadata = { title: "Comunicação" };

export default async function CommunicationPage() {
  const ctx = await requireAppContext({ permission: "communication.send" });
  const data = await apiServer.communication.getCommunicationPage();

  return (
    <CommunicationView
      reminders={data.reminders}
      templates={data.templates}
      logs={data.logs}
      segments={data.segments}
      staff={data.staff}
      services={data.services}
      canCampaign={data.canCampaign}
      canManageTemplates={can(ctx.role, "communication.manage")}
    />
  );
}
