import { Check, Crown } from "lucide-react";
import type { Metadata } from "next";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { formatCurrency, formatDate } from "@/shared/format";
import { subscriptionStatusLabels, subscriptionStatusTone } from "@/shared/schemas/club";
import { PixCard } from "@/web/features/orders/components/pix-card";
import { requirePortalContext } from "@/web/lib/session";
import { RequestPlanButton } from "@/web/features/portal/components/portal-forms";
import { apiServer } from "@/web/api/server";

export const metadata: Metadata = { title: "Assinatura" };

const d = (iso: string) => formatDate(`${iso}T12:00:00`);
const chargeLabels: Record<string, { label: string; tone: "success" | "warning" | "neutral" }> = {
  paid: { label: "Paga", tone: "success" },
  pending: { label: "Em aberto", tone: "warning" },
  cancelled: { label: "Cancelada", tone: "neutral" },
};

export default async function PortalSubscriptionPage() {
  const ctx = await requirePortalContext();
  const { sub, plans } = await apiServer.portal.getPortalSubscriptionPage();
  const s = ctx.settings;
  const pix = s.pixKey && s.pixKeyType && s.pixBeneficiaryName && s.pixCity ? { key: s.pixKey, keyType: s.pixKeyType, name: s.pixBeneficiaryName, city: s.pixCity } : null;

  if (!sub) {
    return (
      <div className="grid gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Clube de assinatura</h1>
        {plans.length === 0 ? (
          <p className="text-sm text-muted-foreground">Esta barbearia ainda não tem clube de assinatura.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Pague um valor fixo por mês e use os serviços incluídos sem se preocupar.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {plans.map((p) => (
                <Card key={p.id}>
                  <CardContent className="grid gap-3 p-5">
                    <p className="flex items-center gap-2 font-semibold">
                      <Crown className="size-4 text-primary" /> {p.name}
                    </p>
                    <p>
                      <span className="text-2xl font-semibold">{formatCurrency(p.priceCents)}</span>
                      <span className="text-sm text-muted-foreground">/mês</span>
                    </p>
                    {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}
                    <ul className="grid gap-1 text-sm">
                      {p.services.map((sv) => (
                        <li key={sv.name} className="flex gap-2">
                          <Check className="mt-0.5 size-4 text-success" /> {sv.name} {sv.quantity ? `(${sv.quantity} por mês)` : "(ilimitado)"}
                        </li>
                      ))}
                    </ul>
                    <RequestPlanButton planId={p.id} />
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  const open = sub.charges.filter((c) => c.status === "pending");
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Minha assinatura</h1>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">{sub.planName}</CardTitle>
          <StatusBadge tone={subscriptionStatusTone[sub.status]}>{subscriptionStatusLabels[sub.status]}</StatusBadge>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm">
          <p>
            <b>{formatCurrency(sub.priceCents)}</b> por mês · ciclo atual de {d(sub.periodStart)} a {d(sub.periodEnd)}
          </p>
          {sub.status === "paused" && sub.pausedUntil && <p className="text-muted-foreground">Pausada até {d(sub.pausedUntil)}.</p>}
          {sub.status === "suspended" && <p className="text-destructive">Assinatura suspensa por falta de pagamento. Pague a mensalidade em aberto para voltar a usar.</p>}
          <div className="grid gap-1">
            {sub.included.map((i) => (
              <p key={i.name} className="flex justify-between rounded-[10px] bg-muted px-3 py-2">
                <span>{i.name}</span>
                <span className="text-muted-foreground">{i.quantity ? `${i.used} de ${i.quantity} usados` : `${i.used} uso(s) · ilimitado`}</span>
              </p>
            ))}
          </div>
        </CardContent>
      </Card>
      {open.map((c) => (
        <Card key={c.id}>
          <CardContent className="grid gap-3 p-5 text-sm">
            <p>
              Mensalidade de <b>{formatCurrency(c.amountCents)}</b> com vencimento em <b>{d(c.dueDate)}</b>.
            </p>
            {pix ? <PixCard pix={pix} amountCents={c.amountCents} txid={`CLUBE${c.id.slice(0, 8)}`} /> : <p className="text-muted-foreground">Combine o pagamento com a barbearia.</p>}
            <p className="text-xs text-muted-foreground">Depois de pagar, a barbearia confirma o recebimento.</p>
          </CardContent>
        </Card>
      ))}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">Mensalidades</CardTitle>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ciclo</TableHead>
              <TableHead>Valor</TableHead>
              <TableHead>Situação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sub.charges.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="whitespace-nowrap">
                  {d(c.periodStart)} a {d(c.periodEnd)}
                </TableCell>
                <TableCell>{formatCurrency(c.amountCents)}</TableCell>
                <TableCell>
                  <StatusBadge tone={chargeLabels[c.status].tone}>{chargeLabels[c.status].label}</StatusBadge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
