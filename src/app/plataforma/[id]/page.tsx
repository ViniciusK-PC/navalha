import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { formatDate, formatPhone, formatRelative } from "@/shared/format";
import { roleLabels, saasPlanLabels } from "@/shared/i18n/pt-BR";
import { toISODate } from "@/shared/time";
import { SubscriptionEditor } from "@/web/features/platform/components/platform-ui";
import { apiServer } from "@/web/api/server";
import { INTEGRATIONS } from "@/shared/schemas/settings";

export const metadata: Metadata = { title: "Barbearia" };

export default async function PlatformOrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await apiServer.platform.getPlatformOrganization(id);
  if (!data) notFound();
  const { org, sub } = data;
  return (
    <div className="grid gap-4">
      <Link href="/plataforma" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" /> Barbearias
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{org.name}</h1>
        <p className="text-sm text-muted-foreground">
          /b/{org.slug} · {[org.city, org.state].filter(Boolean).join(" / ")} · criada em {formatDate(org.createdAt)}
          {org.deletedAt && " · EXCLUÍDA"}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Plano", sub ? saasPlanLabels[sub.plan] : "—"],
          ["Profissionais ativos", String(data.activeStaff)],
          ["Agendamentos em 30 dias", String(data.appts30)],
          ["Última atividade", data.lastActivity ? formatRelative(data.lastActivity) : "—"],
        ].map(([l, v]) => (
          <Card key={l}>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{l}</p>
              <p className="text-lg font-semibold">{v}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Assinatura do Navalha</CardTitle>
        </CardHeader>
        <CardContent>
          <SubscriptionEditor
            organizationId={org.id}
            initial={{ plan: sub?.plan ?? "trial", status: sub?.status ?? "trialing", trialEndsAt: sub?.trialEndsAt ? toISODate(sub.trialEndsAt) : "" }}
          />
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Equipe com acesso</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {data.team.map((m) => (
                <li key={m.email} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {m.name}
                    <span className="block text-xs text-muted-foreground">{m.email}</span>
                  </span>
                  <span className="flex gap-1">
                    {m.isOwner && <StatusBadge tone="gold">Dono</StatusBadge>}
                    <StatusBadge>{roleLabels[m.role]}</StatusBadge>
                  </span>
                </li>
              ))}
            </ul>
            {org.whatsapp && <p className="mt-2 text-sm text-muted-foreground">WhatsApp da barbearia: {formatPhone(org.whatsapp)}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pedidos e interesses</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            {data.requests.length === 0 && data.interests.length === 0 && <p className="text-muted-foreground">Nada por aqui.</p>}
            {data.requests.map((r) => (
              <p key={r.id}>
                {formatDate(r.createdAt)} · pediu o plano <b>{saasPlanLabels[r.requestedPlan]}</b> ({r.status === "pending" ? "pendente" : r.status === "handled" ? "aplicado" : "descartado"})
              </p>
            ))}
            {data.interests.map((i) => (
              <p key={i.id}>Quer ser avisado: {INTEGRATIONS.find((x) => x.key === i.feature)?.title ?? i.feature}</p>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
