import type { Metadata } from "next";
import { formatPhone } from "@/shared/format";
import { PasswordForm } from "@/web/features/profile/components/profile-forms";
import { requirePortalContext } from "@/web/lib/session";
import { ClientProfileForm, DeleteAccountCard } from "@/web/features/portal/components/portal-forms";

export const metadata: Metadata = { title: "Perfil" };

export default async function PortalProfilePage() {
  const ctx = await requirePortalContext();
  const c = ctx.client;
  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">Perfil</h1>
      <ClientProfileForm
        initial={{
          fullName: c.fullName,
          whatsapp: formatPhone(c.phoneWhatsapp),
          email: c.email ?? ctx.user.email,
          birthDate: c.birthDate ?? "",
          marketing: !!c.marketingConsentAt,
        }}
      />
      <p className="-mt-2 text-xs text-muted-foreground">Você entra no sistema com o e-mail {ctx.user.email}.</p>
      <PasswordForm />
      <DeleteAccountCard />
    </div>
  );
}
