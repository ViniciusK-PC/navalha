"use client";

import { Award, Gift, MessageCircle, Scissors } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/web/components/common/empty-state";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { PageHeader } from "@/web/components/common/page-header";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Switch } from "@/web/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/web/components/ui/tabs";
import { centsToInput, formatDateTime } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { fillTemplate, whatsappLink } from "@/shared/whatsapp";
import { api } from "@/web/api/browser";

type Settings = { enabled: boolean; stampsRequired: number; minAmountCents: number; rewardServiceId: string | null; validityMonths: number };
type CardRow = { clientId: string; clientName: string; phone: string | null; stamps: number; rewards: number };
type Redemption = { id: string; clientName: string; createdAt: Date; type: string; stamps: number };

/** Cartão de selos visual (círculos com tesoura). */
export function StampCard({ stamps, required, rewards }: { stamps: number; required: number; rewards: number }) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-1.5" aria-label={`${stamps} de ${required} selos`}>
        {Array.from({ length: required }).map((_, i) => (
          <span
            key={i}
            className={cn("flex size-7 items-center justify-center rounded-full border", i < stamps ? "border-primary bg-primary text-primary-foreground" : "border-dashed text-muted-foreground")}
          >
            <Scissors className="size-3.5" />
          </span>
        ))}
      </div>
      {rewards > 0 && (
        <StatusBadge tone="violet" className="w-fit">
          <Gift className="size-3" /> {rewards} recompensa(s) disponível(is)
        </StatusBadge>
      )}
    </div>
  );
}

export function LoyaltyView({
  settings,
  services,
  cards,
  history,
  canManage,
  template,
  organizationName,
  bookingUrl,
}: {
  settings: Settings;
  services: { id: string; name: string }[];
  cards: CardRow[];
  history: Redemption[];
  canManage: boolean;
  template: string | null;
  organizationName: string;
  bookingUrl: string;
}) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [stamps, setStamps] = useState(String(settings.stampsRequired));
  const [minAmount, setMinAmount] = useState(settings.minAmountCents ? centsToInput(settings.minAmountCents) : "");
  const [reward, setReward] = useState(settings.rewardServiceId ?? "__any");
  const [validity, setValidity] = useState(String(settings.validityMonths));
  const [pending, start] = useTransition();
  const close = cards.filter((c) => c.stamps >= settings.stampsRequired - 2 && c.stamps < settings.stampsRequired);

  return (
    <>
      <PageHeader title="Fidelidade" description="Cartão de selos digital: a cada atendimento, um selo; completou, ganhou." />
      <Tabs defaultValue={settings.enabled ? "clientes" : "configurar"}>
        <TabsList>
          <TabsTrigger value="clientes">Clientes</TabsTrigger>
          <TabsTrigger value="historico">Resgates</TabsTrigger>
          {canManage && <TabsTrigger value="configurar">Configurar</TabsTrigger>}
        </TabsList>

        <TabsContent value="clientes" className="mt-4 grid gap-4">
          {!settings.enabled ? (
            <EmptyState icon={Award} title="Cartão fidelidade desativado" description="Ative na aba Configurar para começar a dar selos automaticamente nas comandas." />
          ) : cards.length === 0 ? (
            <EmptyState icon={Award} title="Nenhum selo ainda" description="Os selos são dados automaticamente ao fechar comandas com serviço." />
          ) : (
            <>
              {close.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Quase lá (faltam 1 ou 2 selos)</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    {close.map((c) => (
                      <Link key={c.clientId} href={`/app/clientes/${c.clientId}`} className="rounded-full border px-3 py-1 text-sm hover:bg-muted">
                        {c.clientName} · falta{settings.stampsRequired - c.stamps > 1 ? "m" : ""} {settings.stampsRequired - c.stamps}
                      </Link>
                    ))}
                  </CardContent>
                </Card>
              )}
              <Card className="divide-y p-0">
                {cards.map((c) => (
                  <div key={c.clientId} className="flex flex-wrap items-center gap-4 p-4">
                    <Link href={`/app/clientes/${c.clientId}`} className="min-w-40 font-medium hover:underline">
                      {c.clientName}
                    </Link>
                    <div className="flex-1">
                      <StampCard stamps={c.stamps} required={settings.stampsRequired} rewards={c.rewards} />
                    </div>
                    {c.phone && template && (
                      <Button asChild variant="ghost" size="icon-sm" aria-label="Avisar no WhatsApp">
                        <a
                          href={whatsappLink(
                            c.phone,
                            fillTemplate(template, {
                              primeiro_nome: c.clientName.split(" ")[0],
                              selos: c.stamps,
                              selos_faltando: Math.max(0, settings.stampsRequired - c.stamps),
                              barbearia: organizationName,
                              link_agendamento: bookingUrl,
                            }),
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <MessageCircle className="size-4" />
                        </a>
                      </Button>
                    )}
                  </div>
                ))}
              </Card>
            </>
          )}
        </TabsContent>

        <TabsContent value="historico" className="mt-4">
          {history.length === 0 ? (
            <EmptyState icon={Gift} title="Nenhum resgate ainda" />
          ) : (
            <Card className="divide-y p-0">
              {history.map((h) => (
                <div key={h.id} className="flex justify-between gap-3 p-3 text-sm">
                  <span>
                    <span className="font-medium">{h.clientName}</span> {h.type === "redeem" ? "resgatou a recompensa" : "teve selos expirados"}
                  </span>
                  <span className="text-muted-foreground">{formatDateTime(h.createdAt)}</span>
                </div>
              ))}
            </Card>
          )}
        </TabsContent>

        {canManage && (
          <TabsContent value="configurar" className="mt-4">
            <Card className="max-w-xl">
              <CardContent className="grid gap-4 p-5">
                <label className="flex items-center justify-between gap-4">
                  <span>
                    <span className="block font-medium">Ativar cartão fidelidade</span>
                    <span className="block text-sm text-muted-foreground">Selos automáticos ao fechar comandas com serviço.</span>
                  </span>
                  <Switch checked={enabled} onCheckedChange={setEnabled} />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Selos para ganhar a recompensa">
                    <Input type="number" min={2} max={30} value={stamps} onChange={(e) => setStamps(e.target.value)} />
                  </Field>
                  <Field label="Valor mínimo da comanda" hint="Vazio = qualquer valor.">
                    <MoneyInput value={minAmount} onChange={setMinAmount} />
                  </Field>
                  <Field label="Recompensa: serviço grátis">
                    <Select value={reward} onValueChange={setReward}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__any">Qualquer serviço</SelectItem>
                        {services.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Validade dos selos (meses)">
                    <Input type="number" min={1} max={36} value={validity} onChange={(e) => setValidity(e.target.value)} />
                  </Field>
                </div>
                <div className="flex justify-end">
                  <Button
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await api.loyalty.saveLoyaltySettings({
                          enabled,
                          stampsRequired: Number(stamps),
                          minAmount,
                          rewardServiceId: reward === "__any" ? null : reward,
                          validityMonths: Number(validity),
                        });
                        if (r.ok) toast.success(r.message);
                        else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
                      })
                    }
                  >
                    Salvar
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}
