import type { Metadata } from "next";
import { formatPhone } from "@/shared/format";
import { BookingWizard } from "@/web/features/booking/components/booking-wizard";
import { apiServer } from "@/web/api/server";
import { requirePortalContext } from "@/web/lib/session";

export const metadata: Metadata = { title: "Agendar" };

export default async function PortalBookingPage({ searchParams }: { searchParams: Promise<{ servicos?: string; barbeiro?: string }> }) {
  const ctx = await requirePortalContext();
  const page = await apiServer.portal.getPortalBookingPage();
  const sp = await searchParams;
  if (!page) {
    return <p className="text-sm text-muted-foreground">O agendamento online desta barbearia está desligado. Fale com ela pelo WhatsApp.</p>;
  }
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Agendar horário</h1>
      <BookingWizard
        page={page}
        initialServiceIds={sp.servicos?.split(",").filter(Boolean)}
        initialStaffId={sp.barbeiro ?? null}
        prefill={{
          fullName: ctx.client.fullName,
          whatsapp: formatPhone(ctx.client.phoneWhatsapp),
          email: ctx.client.email ?? ctx.user.email,
          marketing: !!ctx.client.marketingConsentAt,
        }}
      />
    </div>
  );
}
