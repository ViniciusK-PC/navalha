"use client";

import { Check, Download, FlaskConical, Loader2, PlayCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Progress } from "@/web/components/ui/progress";
import { Textarea } from "@/web/components/ui/textarea";
import { formatCurrency, formatDate } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { SAAS_PLANS } from "@/shared/saas-plans";
import { DemoDataCard } from "@/web/features/demo/components/demo-data-card";
import { INTEGRATIONS } from "@/shared/schemas/settings";
import { api } from "@/web/api/browser";

export function IntegrationsGrid({ interested }: { interested: string[] }) {
  const [done, setDone] = useState(new Set(interested));
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {INTEGRATIONS.map((i) => (
        <Card key={i.key}>
          <CardContent className="grid gap-3 p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{i.title}</p>
              <StatusBadge tone="info">Em breve</StatusBadge>
            </div>
            <p className="text-sm text-muted-foreground">{i.text}</p>
            {done.has(i.key) ? (
              <p className="flex items-center gap-1 text-sm font-medium text-success">
                <Check className="size-4" /> Você será avisado
              </p>
            ) : (
              <Button
                variant="outline"
                className="w-fit"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await api.settings.registerInterest(i.key);
                    if (r.ok) {
                      toast.success(r.message);
                      setDone((s) => new Set(s).add(i.key));
                    } else toast.error(r.error);
                  })
                }
              >
                Quero ser avisado
              </Button>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function PlanSection({
  current,
  status,
  trialEndsAt,
  activeStaff,
  pendingRequest,
}: {
  current: string;
  status: string;
  trialEndsAt: Date | null;
  activeStaff: number;
  pendingRequest: string | null;
}) {
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();
  const [requested, setRequested] = useState(pendingRequest);
  const plan = SAAS_PLANS.find((p) => p.key === current);
  const limit = plan?.staffLimit ?? null;
  const trialDays = trialEndsAt ? Math.max(0, Math.ceil((trialEndsAt.getTime() - Date.now()) / 86_400_000)) : null;
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Seu plano</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-sm text-muted-foreground">Plano atual</p>
            <p className="text-lg font-semibold">{status === "trialing" ? "Teste grátis" : (plan?.name ?? current)}</p>
            {status === "trialing" && trialEndsAt && (
              <p className="text-sm text-muted-foreground">
                {trialDays} dia(s) restantes · até {formatDate(trialEndsAt)}
              </p>
            )}
          </div>
          <div className="sm:col-span-2">
            <p className="text-sm text-muted-foreground">Profissionais ativos</p>
            <p className="text-lg font-semibold">
              {activeStaff}
              {limit ? ` de ${limit}` : ""}
            </p>
            {limit && <Progress value={Math.min(100, (activeStaff / limit) * 100)} className="mt-1 h-1.5" />}
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        {SAAS_PLANS.map((p) => (
          <Card key={p.key} className={cn(p.featured && "border-primary")}>
            <CardContent className="grid gap-3 p-5">
              <div className="flex items-center justify-between">
                <p className="font-semibold">{p.name}</p>
                {p.featured && <StatusBadge tone="gold">Mais escolhido</StatusBadge>}
              </div>
              <p>
                <span className="text-2xl font-semibold">{formatCurrency(p.monthlyCents)}</span>
                <span className="text-sm text-muted-foreground">/mês</span>
              </p>
              <ul className="grid gap-1 text-sm text-muted-foreground">
                {p.highlights.map((h) => (
                  <li key={h} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" /> {h}
                  </li>
                ))}
              </ul>
              {current === p.key && status !== "trialing" ? (
                <StatusBadge tone="success" className="w-fit">
                  Seu plano
                </StatusBadge>
              ) : (
                <Button
                  variant={p.featured ? "default" : "outline"}
                  disabled={pending || !!requested}
                  onClick={() =>
                    start(async () => {
                      const r = await api.settings.requestPlanChange(p.key, notes);
                      if (r.ok) {
                        toast.success(r.message);
                        setRequested(p.key);
                      } else toast.error(r.error);
                    })
                  }
                >
                  {requested === p.key ? "Pedido enviado" : "Solicitar este plano"}
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      {!requested && (
        <Card>
          <CardContent className="grid gap-2 p-5">
            <p className="text-sm font-medium">Observação para o pedido (opcional)</p>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: preferimos o plano anual." />
          </CardContent>
        </Card>
      )}
      {requested && <p className="text-sm text-muted-foreground">Seu pedido de mudança de plano está em análise. Entraremos em contato.</p>}
      <p className="text-xs text-muted-foreground">Todos os planos incluem todas as funcionalidades. No plano anual, você ganha 2 meses grátis.</p>
    </div>
  );
}

export function DataPrivacy({ hasDemo, isOwner, orgName }: { hasDemo: boolean; isOwner: boolean; orgName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Exportar dados</CardTitle>
          <CardDescription>Baixe tudo (clientes, agenda, comandas, financeiro…) em planilhas CSV dentro de um arquivo ZIP.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <a href="/app/configuracoes/dados/exportar" download>
              <Download className="size-4" /> Exportar todos os dados
            </a>
          </Button>
        </CardContent>
      </Card>

      {hasDemo ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dados de demonstração</CardTitle>
            <CardDescription>Remove tudo o que foi criado como exemplo. Seus dados reais continuam.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => setConfirmDemo(true)}>
              <FlaskConical className="size-4" /> Remover dados de demonstração
            </Button>
          </CardContent>
        </Card>
      ) : (
        <DemoDataCard />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rotinas automáticas</CardTitle>
          <CardDescription>Todo dia o sistema gera as cobranças do clube, repete as despesas mensais, vence selos antigos e cria os avisos. Rode agora, se quiser.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await api.settings.runMaintenanceNow();
                if (r.ok) {
                  toast.success(
                    `${r.message} ${r.data.subscriptions} assinatura(s) conferida(s), ${r.data.expenses} despesa(s) criada(s), ${r.data.notices} aviso(s).`,
                  );
                  router.refresh();
                } else toast.error(r.error);
              })
            }
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <PlayCircle className="size-4" />} Executar rotinas agora
          </Button>
        </CardContent>
      </Card>

      {isOwner && (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-base text-destructive">Excluir barbearia</CardTitle>
            <CardDescription>A barbearia, a página de agendamento e o acesso de toda a equipe deixam de existir. Exporte os dados antes.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" /> Excluir barbearia
            </Button>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmDemo}
        onOpenChange={setConfirmDemo}
        title="Remover os dados de demonstração?"
        description="Equipe, clientes, atendimentos, comandas e demais registros de exemplo serão apagados."
        confirmLabel="Remover"
        destructive
        onConfirm={async () => {
          const r = await api.demo.clearDemoData();
          if (r.ok) {
            toast.success(r.message);
            router.refresh();
          } else toast.error(r.error);
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Excluir a barbearia definitivamente?"
        description={`Digite o nome da barbearia (${orgName}) para confirmar.`}
        confirmLabel="Excluir"
        destructive
        typeToConfirm={orgName}
        onConfirm={async () => {
          const r = await api.settings.deleteOrganization(orgName);
          if (r && !r.ok) toast.error(r.error);
        }}
      />
    </div>
  );
}
