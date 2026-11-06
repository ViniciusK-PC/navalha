import { CalendarPlus, ChevronRight, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StatusBadge } from "@/web/components/common/status-badge";
import { UrlToasts } from "@/web/components/common/url-toasts";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { formatCurrency, formatDate, formatLongDate, formatTime, greeting } from "@/shared/format";
import { StampCard } from "@/web/features/loyalty/components/loyalty-view";
import { PixCard } from "@/web/features/orders/components/pix-card";
import { requirePortalContext } from "@/web/lib/session";
import { NextAppointmentActions } from "@/web/features/portal/components/portal-forms";
import { apiServer } from "@/web/api/server";
import { appointmentStatusLabels, appointmentStatusTone } from "@/shared/schemas/scheduling";
import { subscriptionStatusLabels, subscriptionStatusTone } from "@/shared/schemas/club";

export const metadata: Metadata = { title: "Início" };

// No celular, Assinatura e Fidelidade ficam como atalhos no Início (a barra de baixo tem 4 itens).
const EXTRA_LINKS = [
  { href: "/cliente/assinatura", label: "Assinatura" },
  { href: "/cliente/fidelidade", label: "Fidelidade" },
];

export default async function PortalHome() {
  const ctx = await requirePortalContext();
  const { home, sub } = await apiServer.portal.getPortalHomePage();
  const s = ctx.settings;
  const next = home.upcoming[0];
  const address = [ctx.organization.street && `${ctx.organization.street}${ctx.organization.number ? `, ${ctx.organization.number}` : ""}`, ctx.organization.city].filter(Boolean).join(" · ");
  const openCharge = sub?.charges.find((c) => c.status === "pending");
  const pix = s.pixKey && s.pixKeyType && s.pixBeneficiaryName && s.pixCity ? { key: s.pixKey, keyType: s.pixKeyType, name: s.pixBeneficiaryName, city: s.pixCity } : null;
  const againHref = home.again
    ? `/cliente/agendar?servicos=${home.again.serviceIds.join(",")}${home.again.staffId ? `&barbeiro=${home.again.staffId}` : ""}`
    : "/cliente/agendar";

  return (
    <div className="grid gap-5">
      <Suspense>
        <UrlToasts messages={{ "bem-vindo=1": { type: "success", text: "Conta criada! Agora é só agendar por aqui." } }} />
      </Suspense>
      <div>
        <p className="text-sm capitalize text-muted-foreground">{formatLongDate()}</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {greeting()}, {ctx.client.fullName.split(" ")[0]}
        </h1>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{next ? "Seu próximo horário" : "Nenhum horário marcado"}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {next ? (
            <>
              <div>
                <p className="text-lg font-semibold capitalize">
                  {formatDate(next.startsAt)} às {formatTime(next.startsAt)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {next.services.join(" + ")} com {next.staffName}
                </p>
                <StatusBadge tone={appointmentStatusTone[next.status]} className="mt-1">
                  {appointmentStatusLabels[next.status]}
                </StatusBadge>
              </div>
              <NextAppointmentActions
                token={next.token}
                status={next.status}
                ics={{
                  title: `${next.services.join(" + ")} · ${ctx.organization.name}`,
                  description: `Com ${next.staffName}.`,
                  location: address,
                  start: next.startsAt.toISOString(),
                  end: next.endsAt.toISOString(),
                }}
              />
              {home.upcoming.length > 1 && <p className="text-xs text-muted-foreground">Você tem mais {home.upcoming.length - 1} horário(s) marcado(s).</p>}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Escolha o serviço e o horário que preferir.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {home.again && (
              <Button asChild>
                <Link href={againHref}>
                  <RotateCcw className="size-4" /> Agendar de novo: {home.again.names.join(" + ")}
                </Link>
              </Button>
            )}
            <Button asChild variant={home.again ? "outline" : "default"}>
              <Link href="/cliente/agendar">
                <CalendarPlus className="size-4" /> Novo agendamento
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        {s.loyaltyEnabled && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Cartão fidelidade</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <StampCard stamps={home.card.stamps} required={s.loyaltyStampsRequired} rewards={home.card.rewards} />
              <Link href="/cliente/fidelidade" className="text-sm text-accent-text hover:underline">
                Ver detalhes
              </Link>
            </CardContent>
          </Card>
        )}
        {sub && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base">{sub.planName}</CardTitle>
              <StatusBadge tone={subscriptionStatusTone[sub.status]}>{subscriptionStatusLabels[sub.status]}</StatusBadge>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {sub.included.map((i) => (
                <p key={i.name} className="flex justify-between">
                  <span>{i.name}</span>
                  <span className="text-muted-foreground">{i.quantity ? `${i.used} de ${i.quantity} no ciclo` : `${i.used} uso(s) · ilimitado`}</span>
                </p>
              ))}
              {openCharge && (
                <div className="grid gap-2 rounded-[10px] bg-muted p-3">
                  <p>
                    Mensalidade de {formatCurrency(openCharge.amountCents)} vence em <b>{formatDate(`${openCharge.dueDate}T12:00:00`)}</b>.
                  </p>
                  {pix && <PixCard pix={pix} amountCents={openCharge.amountCents} txid={`CLUBE${openCharge.id.slice(0, 8)}`} />}
                </div>
              )}
              <Link href="/cliente/assinatura" className="text-accent-text hover:underline">
                Ver assinatura
              </Link>
            </CardContent>
          </Card>
        )}
      </div>

      {home.photos.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Seus últimos cortes</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {home.photos.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.id} src={p.url} alt={`Foto de ${formatDate(p.createdAt)}`} className="aspect-square w-full rounded-[10px] object-cover" />
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-2 md:hidden">
        {EXTRA_LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="flex items-center justify-between rounded-[10px] border bg-card px-4 py-3 text-sm font-medium">
            {l.label} <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        ))}
      </div>
    </div>
  );
}
