import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { rowsToWeek } from "@/shared/schemas/hours";
import { SUGGESTED_SERVICES } from "@/shared/organization-defaults";
import { OnboardingWizard } from "@/web/features/onboarding/components/onboarding-wizard";

export const metadata: Metadata = { title: "Configuração inicial" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ passo?: string }> }) {
  const ctx = await requireAppContext({ allowIncompleteOnboarding: true });
  if (ctx.role !== "admin") redirect("/app");
  if (ctx.organization.onboardingCompletedAt) redirect("/app");

  const { hours, existingServices, staff, methods } = await apiServer.onboarding.getOnboardingPage();

  const { passo } = await searchParams;
  const saved = ctx.organization.onboardingStep;
  const requested = Number(passo);
  const step = Number.isInteger(requested) && requested >= 1 && requested <= saved ? requested : saved;

  const org = ctx.organization;
  return (
    <OnboardingWizard
      step={Math.min(step, 6)}
      savedStep={saved}
      userName={ctx.user.fullName}
      business={{
        name: org.name,
        whatsapp: org.whatsapp ?? "",
        cep: org.cep ?? "",
        street: org.street ?? "",
        number: org.number ?? "",
        district: org.district ?? "",
        city: org.city ?? "",
        state: (org.state ?? "") as never,
        slug: org.slug,
        logoUrl: org.logoUrl,
      }}
      hours={{ days: rowsToWeek(hours), operationMode: ctx.settings.operationMode }}
      existingServices={existingServices}
      suggestedServices={SUGGESTED_SERVICES}
      ownerHasStaff={staff.some((s) => s.userId === ctx.user.id)}
      otherStaff={staff.filter((s) => s.userId !== ctx.user.id).map((s) => s.fullName)}
      payments={{
        methods: methods.map((m) => ({ id: m.id, label: m.label, feePercent: m.feePercent, isActive: m.isActive })),
        pixKeyType: ctx.settings.pixKeyType ?? "",
        pixKey: ctx.settings.pixKey ?? "",
        pixBeneficiaryName: ctx.settings.pixBeneficiaryName ?? org.name.slice(0, 25),
        pixCity: ctx.settings.pixCity ?? (org.city ?? "").slice(0, 15),
      }}
    />
  );
}
