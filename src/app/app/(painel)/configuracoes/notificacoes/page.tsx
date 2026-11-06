import type { Metadata } from "next";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { notificationTypeLabels } from "@/shared/i18n/pt-BR";
import { NotificationPrefsForm } from "@/web/features/settings/components/rules-forms";

export const metadata: Metadata = { title: "Notificações · Configurações" };

type NotificationType = keyof typeof notificationTypeLabels;

// Cada papel só vê os avisos que pode receber.
const BY_ROLE: Record<string, NotificationType[]> = {
  admin: Object.keys(notificationTypeLabels) as NotificationType[],
  receptionist: [
    "online_booking",
    "client_cancelled",
    "client_rescheduled",
    "waitlist_joined",
    "waitlist_slot",
    "low_review",
    "subscription_request",
    "unconfirmed_tomorrow",
    "birthdays",
    "cash_difference",
    "cash_left_open",
  ],
  barber: ["online_booking", "client_cancelled", "client_rescheduled", "low_review"],
};

export default async function NotificationSettingsPage() {
  const ctx = await requireAppContext({ permission: "profile.edit" });
  const { prefs } = await apiServer.settings.getNotificationPrefsPage();
  return <NotificationPrefsForm initial={prefs} types={BY_ROLE[ctx.role] ?? []} />;
}
