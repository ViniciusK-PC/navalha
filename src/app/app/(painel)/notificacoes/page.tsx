import { Bell } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/web/components/common/empty-state";
import { PageHeader } from "@/web/components/common/page-header";
import { Card } from "@/web/components/ui/card";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { formatDateTime } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { MarkAllReadButton } from "@/web/features/notifications/mark-all-read-button";

export const metadata: Metadata = { title: "Notificações" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  await requireAppContext();
  const { filtro } = await searchParams;
  const unreadOnly = filtro === "nao-lidas";
  const rows = await apiServer.notifications.listNotifications({ unreadOnly });

  return (
    <>
      <PageHeader title="Notificações" description="Avisos de agendamentos, avaliações, caixa e equipe." actions={<MarkAllReadButton />} />
      <div className="mb-4 flex gap-2">
        {[
          { href: "/app/notificacoes", label: "Todas", active: !unreadOnly },
          { href: "/app/notificacoes?filtro=nao-lidas", label: "Não lidas", active: unreadOnly },
        ].map((t) => (
          <Link key={t.href} href={t.href} className={cn("rounded-full border px-3 py-1 text-sm", t.active && "border-primary bg-primary-soft font-medium")}>
            {t.label}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Bell} title={unreadOnly ? "Tudo lido!" : "Nenhuma notificação"} />
      ) : (
        <Card className="divide-y p-0">
          {rows.map((n) => {
            const content = (
              <>
                <p className="font-medium">{n.title}</p>
                {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
                <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
              </>
            );
            return (
              <div key={n.id} className={cn("p-4", !n.readAt && "bg-primary-soft/40")}>
                {n.link ? (
                  <Link href={n.link} className="block hover:underline">
                    {content}
                  </Link>
                ) : (
                  content
                )}
              </div>
            );
          })}
        </Card>
      )}
    </>
  );
}
