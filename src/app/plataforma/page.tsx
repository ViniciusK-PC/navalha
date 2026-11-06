import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FilterBar } from "@/web/components/common/filter-bar";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { formatDate, formatRelative } from "@/shared/format";
import { saasPlanLabels, saasStatusLabels } from "@/shared/i18n/pt-BR";
import { cn } from "@/web/lib/utils";
import { PlanRequestActions } from "@/web/features/platform/components/platform-ui";
import { apiServer } from "@/web/api/server";
import { INTEGRATIONS } from "@/shared/schemas/settings";

export const metadata: Metadata = { title: "Barbearias" };

const TABS = [
  { key: "barbearias", label: "Barbearias" },
  { key: "pedidos", label: "Pedidos de plano" },
  { key: "interesses", label: "Quero ser avisado" },
];
const statusTone = { trialing: "info", active: "success", past_due: "warning", cancelled: "neutral" } as const;
const requestLabels = { pending: "Pendente", handled: "Aplicado", dismissed: "Descartado" } as const;

export default async function PlatformPage({ searchParams }: { searchParams: Promise<{ aba?: string; q?: string; plano?: string; situacao?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.aba) ? sp.aba! : "barbearias";

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Painel da plataforma</h1>
      <nav className="flex w-fit gap-1 rounded-[10px] bg-muted p-1">
        {TABS.map((t) => (
          <Link key={t.key} href={`/plataforma?aba=${t.key}`} className={cn("rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground", tab === t.key && "bg-card text-foreground shadow-sm")}>
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "barbearias" && <Organizations sp={sp} />}
      {tab === "pedidos" && <Requests />}
      {tab === "interesses" && <Interests />}
    </div>
  );
}

async function Organizations({ sp }: { sp: { q?: string; plano?: string; situacao?: string } }) {
  const rows = await apiServer.platform.getPlatformOrganizations({ q: sp.q, plan: sp.plano, status: sp.situacao });
  const counts = { total: rows.length, trial: rows.filter((r) => r.status === "trialing").length, active: rows.filter((r) => r.status === "active").length };
  return (
    <>
      <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
        {[
          ["Barbearias", counts.total],
          ["Em teste", counts.trial],
          ["Pagantes", counts.active],
        ].map(([l, v]) => (
          <Card key={l}>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{l}</p>
              <p className="text-2xl font-semibold">{v}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Suspense>
        <FilterBar
          searchPlaceholder="Buscar por nome, cidade ou e-mail…"
          selects={[
            { key: "plano", placeholder: "Plano", allLabel: "Todos os planos", options: Object.entries(saasPlanLabels).map(([value, label]) => ({ value, label })) },
            { key: "situacao", placeholder: "Situação", allLabel: "Todas as situações", options: Object.entries(saasStatusLabels).map(([value, label]) => ({ value, label })) },
          ]}
        />
      </Suspense>
      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Barbearia</TableHead>
                <TableHead>Dono</TableHead>
                <TableHead>Plano</TableHead>
                <TableHead>Fim do teste</TableHead>
                <TableHead className="text-right">Profissionais</TableHead>
                <TableHead className="text-right">Agend. 30 dias</TableHead>
                <TableHead>Criada em</TableHead>
                <TableHead>Última atividade</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link href={`/plataforma/${r.id}`} className="font-medium hover:underline">
                      {r.name}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{[r.city, r.state].filter(Boolean).join(" / ") || "—"}</span>
                  </TableCell>
                  <TableCell>
                    {r.ownerName ?? "—"}
                    <span className="block text-xs text-muted-foreground">{r.ownerEmail}</span>
                  </TableCell>
                  <TableCell>
                    <span className="block">{r.plan ? saasPlanLabels[r.plan] : "—"}</span>
                    {r.status && <StatusBadge tone={statusTone[r.status]}>{saasStatusLabels[r.status]}</StatusBadge>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{r.trialEndsAt ? formatDate(r.trialEndsAt) : "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.activeStaff}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.appts30}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(r.createdAt)}</TableCell>
                  <TableCell className="whitespace-nowrap">{r.lastActivity ? formatRelative(r.lastActivity) : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </>
  );
}

async function Requests() {
  const rows = await apiServer.platform.getPlatformPlanRequests();
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nenhum pedido de mudança de plano.</p>;
  return (
    <Card className="overflow-hidden p-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Data</TableHead>
            <TableHead>Barbearia</TableHead>
            <TableHead>Pedido</TableHead>
            <TableHead>Observação</TableHead>
            <TableHead>Situação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.req.id}>
              <TableCell className="whitespace-nowrap">{formatDate(r.req.createdAt)}</TableCell>
              <TableCell>
                <Link href={`/plataforma/${r.orgId}`} className="hover:underline">
                  {r.orgName}
                </Link>
                <span className="block text-xs text-muted-foreground">{r.requestedBy}</span>
              </TableCell>
              <TableCell>
                {r.currentPlan ? saasPlanLabels[r.currentPlan] : "—"} → <b>{saasPlanLabels[r.req.requestedPlan]}</b>
              </TableCell>
              <TableCell className="max-w-56 truncate">{r.req.notes ?? "—"}</TableCell>
              <TableCell>{r.req.status === "pending" ? <PlanRequestActions id={r.req.id} /> : <StatusBadge>{requestLabels[r.req.status]}</StatusBadge>}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

async function Interests() {
  const rows = await apiServer.platform.getPlatformInterests();
  if (!rows.length) return <p className="text-sm text-muted-foreground">Ninguém pediu para ser avisado ainda.</p>;
  const byFeature = INTEGRATIONS.map((i) => ({ ...i, count: rows.filter((r) => r.feature === i.key).length }));
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {byFeature.map((f) => (
          <Card key={f.key}>
            <CardHeader className="pb-1">
              <CardTitle className="text-sm font-medium">{f.title}</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{f.count}</CardContent>
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Barbearia</TableHead>
              <TableHead>Integração</TableHead>
              <TableHead>Quem pediu</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={i}>
                <TableCell className="whitespace-nowrap">{formatDate(r.createdAt)}</TableCell>
                <TableCell>{r.orgName}</TableCell>
                <TableCell>{INTEGRATIONS.find((x) => x.key === r.feature)?.title ?? r.feature}</TableCell>
                <TableCell>{r.userEmail ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
