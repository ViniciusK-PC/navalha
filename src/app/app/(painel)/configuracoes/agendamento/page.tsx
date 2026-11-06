import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { BookingSettingsForm } from "@/web/features/settings/components/booking-settings-form";

export const metadata: Metadata = { title: "Agendamento online · Configurações" };

export default async function BookingSettingsPage() {
  const ctx = await requireAppContext({ permission: "settings.organization" });
  const s = ctx.settings;
  return (
    <BookingSettingsForm
      slug={ctx.organization.slug}
      initial={{
        onlineBookingEnabled: s.onlineBookingEnabled,
        operationMode: s.operationMode,
        slotIntervalMin: s.slotIntervalMin,
        minAdvanceMin: s.minAdvanceMin,
        maxAdvanceDays: s.maxAdvanceDays,
        bufferMin: s.bufferMin,
        allowChooseBarber: s.allowChooseBarber,
        cancelDeadlineHours: s.cancelDeadlineHours,
        maxFutureBookingsPerClient: s.maxFutureBookingsPerClient,
        blockAfterNoShows: s.blockAfterNoShows,
        confirmationMessage: s.confirmationMessage ?? "",
        googleReviewUrl: s.googleReviewUrl ?? "",
      }}
    />
  );
}
