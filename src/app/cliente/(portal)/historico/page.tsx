import { History, Star } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/web/components/common/empty-state";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import { formatCurrency, formatDate, formatTime } from "@/shared/format";
import { requirePortalContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { appointmentStatusLabels, appointmentStatusTone } from "@/shared/schemas/scheduling";

export const metadata: Metadata = { title: "Histórico" };

export default async function PortalHistoryPage() {
  const ctx = await requirePortalContext();
  const visits = await apiServer.portal.getPortalHistoryPage();
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Histórico</h1>
      {visits.length === 0 ? (
        <EmptyState icon={History} title="Nenhuma visita ainda" description="Depois do seu primeiro atendimento, ele aparece aqui." />
      ) : (
        <div className="grid gap-2">
          {visits.map((v) => (
            <Card key={v.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">{v.services.join(" + ") || "Atendimento"}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(v.startsAt)} às {formatTime(v.startsAt)} · com {v.staffName}
                    {v.totalCents !== null && ` · ${formatCurrency(v.totalCents)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {v.status !== "completed" && <StatusBadge tone={appointmentStatusTone[v.status]}>{appointmentStatusLabels[v.status]}</StatusBadge>}
                  {v.rating && (
                    <span className="flex items-center gap-1 text-sm text-muted-foreground">
                      <Star className="size-4 fill-primary text-primary" /> {v.rating}
                    </span>
                  )}
                  {v.reviewUrl && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={v.reviewUrl}>Avaliar</Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Cliente desde {formatDate(ctx.client.createdAt)}.</p>
    </div>
  );
}
