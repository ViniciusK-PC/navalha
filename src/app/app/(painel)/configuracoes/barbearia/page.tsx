import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { formatPhone } from "@/shared/format";
import { todayISO } from "@/shared/time";
import { rowsToWeek } from "@/shared/schemas/hours";
import { UFS } from "@/shared/schemas/onboarding";
import { ClosedDatesCard, OpeningHoursForm, OrganizationInfoForm } from "@/web/features/settings/components/organization-forms";

export const metadata: Metadata = { title: "Barbearia · Configurações" };

export default async function OrganizationSettingsPage() {
  const ctx = await requireAppContext({ permission: "settings.organization" });
  const org = ctx.organization;
  const { origin, hours, closedDates } = await apiServer.settings.getOrganizationSettingsPage();
  const cep = org.cep ? `${org.cep.slice(0, 5)}-${org.cep.slice(5)}` : "";
  return (
    <div className="grid gap-6">
      <OrganizationInfoForm
        origin={origin}
        initial={{
          name: org.name,
          legalName: org.legalName ?? "",
          document: org.document ?? "",
          phone: org.phone ? formatPhone(org.phone) : "",
          whatsapp: org.whatsapp ? formatPhone(org.whatsapp) : "",
          email: org.email ?? "",
          instagram: org.instagram ? `@${org.instagram}` : "",
          cep,
          street: org.street ?? "",
          number: org.number ?? "",
          complement: org.complement ?? "",
          district: org.district ?? "",
          city: org.city ?? "",
          state: ((UFS as readonly string[]).includes(org.state ?? "") ? org.state : "SP") as (typeof UFS)[number],
          description: org.description ?? "",
          slug: org.slug,
        }}
      />
      <OpeningHoursForm initial={rowsToWeek(hours)} />
      <ClosedDatesCard dates={closedDates} today={todayISO()} />
    </div>
  );
}
