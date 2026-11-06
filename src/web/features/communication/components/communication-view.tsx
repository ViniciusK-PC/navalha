"use client";

import { BellRing, Loader2, Megaphone, MessageCircle, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { EmptyState } from "@/web/components/common/empty-state";
import { Field } from "@/web/components/common/field";
import { PageHeader } from "@/web/components/common/page-header";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Switch } from "@/web/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/web/components/ui/tabs";
import { Textarea } from "@/web/components/ui/textarea";
import { formatDateTime, formatPhone } from "@/shared/format";
import { fillTemplate } from "@/shared/whatsapp";
import type { QueueItem } from "@/api/modules/communication/queries";
import { WhatsAppQueue } from "@/web/features/communication/components/whatsapp-queue";
import { api } from "@/web/api/browser";

type Template = { id: string; key: string; name: string; category: string; body: string; isDefault: boolean; isActive: boolean };
type Log = { id: string; createdAt: Date; clientName: string | null; templateName: string | null; sentByName: string | null; toAddress: string; status: string };

const VARIABLES = [
  "primeiro_nome",
  "nome",
  "barbearia",
  "barbeiro",
  "servicos",
  "data",
  "hora",
  "link_gerenciar",
  "link_agendamento",
  "link_avaliacao",
  "valor",
  "vencimento",
  "chave_pix",
  "dias_desde_ultima_visita",
  "selos",
  "selos_faltando",
];

const SAMPLE = {
  primeiro_nome: "Carlos",
  nome: "Carlos Souza",
  barbearia: "Barbearia",
  barbeiro: "Diego",
  servicos: "Corte + Barba",
  data: "14/11/2026",
  hora: "15:30",
  link_gerenciar: "https://…/a/…",
  link_agendamento: "https://…/b/…",
  link_avaliacao: "https://…/avaliar/…",
  valor: "R$ 89,90",
  vencimento: "10/11/2026",
  chave_pix: "pix@barbearia.com",
  dias_desde_ultima_visita: 25,
  selos: 8,
  selos_faltando: 2,
};

const categoryLabels: Record<string, string> = {
  agendamento: "Agendamento",
  relacionamento: "Relacionamento",
  retorno: "Retorno",
  clube: "Clube",
  fidelidade: "Fidelidade",
  campanha: "Campanha",
};

export function CommunicationView({
  reminders,
  templates,
  logs,
  segments,
  staff,
  services,
  canCampaign,
  canManageTemplates,
}: {
  reminders: { today: QueueItem[]; tomorrow: QueueItem[] };
  templates: Template[];
  logs: Log[];
  segments: Record<string, string>;
  staff: { id: string; fullName: string }[];
  services: { id: string; name: string }[];
  canCampaign: boolean;
  canManageTemplates: boolean;
}) {
  const [queue, setQueue] = useState<{ title: string; items: QueueItem[] } | null>(null);
  const [editing, setEditing] = useState<Template | null | "new">(null);
  const [deleting, setDeleting] = useState<Template | null>(null);

  return (
    <>
      <PageHeader title="Comunicação" description="Lembretes, campanhas e mensagens prontas pelo WhatsApp, com um toque." />
      <Tabs defaultValue="lembretes">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="lembretes">Lembretes</TabsTrigger>
          {canCampaign && <TabsTrigger value="campanhas">Campanhas</TabsTrigger>}
          <TabsTrigger value="modelos">Modelos</TabsTrigger>
          {canCampaign && <TabsTrigger value="historico">Histórico</TabsTrigger>}
        </TabsList>

        <TabsContent value="lembretes" className="mt-4 grid gap-4 lg:grid-cols-2">
          {(
            [
              { key: "tomorrow", title: "Amanhã", hint: "Peça a confirmação na véspera: reduz muito as faltas.", items: reminders.tomorrow },
              { key: "today", title: "Hoje", hint: "Lembrete rápido para quem ainda não foi avisado.", items: reminders.today },
            ] as const
          ).map((g) => (
            <Card key={g.key}>
              <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                <div>
                  <CardTitle className="text-base">{g.title}</CardTitle>
                  <p className="text-sm text-muted-foreground">{g.hint}</p>
                </div>
                {g.items.length > 0 && (
                  <Button size="sm" onClick={() => setQueue({ title: `Lembretes de ${g.title.toLowerCase()}`, items: [...g.items] })}>
                    <BellRing className="size-4" /> Enviar ({g.items.length})
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {g.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Ninguém para lembrar. Tudo em dia!</p>
                ) : (
                  <ul className="grid gap-2 text-sm">
                    {g.items.map((i) => (
                      <li key={i.key} className="flex justify-between gap-2">
                        <span className="font-medium">{i.clientName}</span>
                        <span className="text-right text-muted-foreground">{i.detail}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        {canCampaign && (
          <TabsContent value="campanhas" className="mt-4">
            <CampaignBuilder segments={segments} templates={templates.filter((t) => t.isActive)} staff={staff} services={services} onStart={(items, title) => setQueue({ items, title })} />
          </TabsContent>
        )}

        <TabsContent value="modelos" className="mt-4 grid gap-3">
          {canManageTemplates && (
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setEditing("new")}>
                <Plus className="size-4" /> Novo modelo
              </Button>
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {templates.map((t) => (
              <Card key={t.id} className={!t.isActive ? "opacity-60" : undefined}>
                <CardContent className="grid gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{t.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {categoryLabels[t.category] ?? t.category} {t.isDefault && "· padrão"}
                      </p>
                    </div>
                    {!t.isActive && <StatusBadge>Desativado</StatusBadge>}
                  </div>
                  <p className="line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">{t.body}</p>
                  {canManageTemplates && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(t)}>
                        <Pencil className="size-4" /> Editar
                      </Button>
                      {!t.isDefault && (
                        <Button size="sm" variant="ghost" onClick={() => setDeleting(t)}>
                          <Trash2 className="size-4" /> Excluir
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {canCampaign && (
          <TabsContent value="historico" className="mt-4">
            {logs.length === 0 ? (
              <EmptyState icon={MessageCircle} title="Nenhuma mensagem enviada ainda" />
            ) : (
              <Card className="overflow-hidden p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead className="hidden sm:table-cell">Modelo</TableHead>
                      <TableHead className="hidden md:table-cell">Enviada por</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="whitespace-nowrap">{formatDateTime(l.createdAt)}</TableCell>
                        <TableCell>
                          {l.clientName ?? "—"}
                          <span className="block text-xs text-muted-foreground">{formatPhone(l.toAddress)}</span>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">{l.templateName ?? "Mensagem avulsa"}</TableCell>
                        <TableCell className="hidden md:table-cell">{l.sentByName ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            )}
          </TabsContent>
        )}
      </Tabs>

      {queue && <WhatsAppQueue items={queue.items} title={queue.title} open={!!queue} onOpenChange={(o) => !o && setQueue(null)} />}
      <TemplateDialog value={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Excluir o modelo “${deleting?.name}”?`}
        description="As mensagens já enviadas continuam no histórico."
        confirmLabel="Excluir"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const r = await api.communication.deleteTemplate(deleting.id);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        }}
      />
    </>
  );
}

function CampaignBuilder({
  segments,
  templates,
  staff,
  services,
  onStart,
}: {
  segments: Record<string, string>;
  templates: Template[];
  staff: { id: string; fullName: string }[];
  services: { id: string; name: string }[];
  onStart: (items: QueueItem[], title: string) => void;
}) {
  const [segment, setSegment] = useState("para-retorno");
  const [staffId, setStaffId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [templateId, setTemplateId] = useState(templates.find((t) => t.key === "time_to_return")?.id ?? templates[0]?.id ?? "");
  const [recipients, setRecipients] = useState<QueueItem[] | null>(null);
  const [pending, start] = useTransition();

  return (
    <Card className="max-w-3xl">
      <CardContent className="grid gap-4 p-5">
        <p className="text-sm text-muted-foreground">
          Só entram clientes que aceitaram receber mensagens (LGPD). Você abre o WhatsApp de cada um, com o texto pronto.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Quem vai receber">
            <Select value={segment} onValueChange={(v) => { setSegment(v); setRecipients(null); }}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(segments).map(([k, l]) => (
                  <SelectItem key={k} value={k}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {segment === "barbeiro" && (
            <Field label="Barbeiro">
              <Select value={staffId} onValueChange={(v) => { setStaffId(v); setRecipients(null); }}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Escolha" />
                </SelectTrigger>
                <SelectContent>
                  {staff.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          {segment === "servico" && (
            <Field label="Serviço">
              <Select value={serviceId} onValueChange={(v) => { setServiceId(v); setRecipients(null); }}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Escolha" />
                </SelectTrigger>
                <SelectContent>
                  {services.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field label="Mensagem">
            <Select value={templateId} onValueChange={(v) => { setTemplateId(v); setRecipients(null); }}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={pending || !templateId}
            onClick={() =>
              start(async () => {
                try {
                  setRecipients(await api.communication.loadCampaign({ segment, staffId, serviceId, templateId }));
                } catch {
                  toast.error("Não foi possível carregar os destinatários.");
                }
              })
            }
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Megaphone className="size-4" />} Ver destinatários
          </Button>
          {recipients && recipients.length > 0 && (
            <Button onClick={() => onStart(recipients, `Campanha: ${segments[segment]}`)}>
              <Send className="size-4" /> Começar envio ({recipients.length})
            </Button>
          )}
        </div>
        {recipients && (
          <div className="grid gap-2">
            <p className="text-sm font-medium">{recipients.length === 0 ? "Nenhum cliente neste grupo (com consentimento)." : `${recipients.length} cliente(s)`}</p>
            {recipients[0] && <p className="whitespace-pre-wrap rounded-[10px] bg-muted p-3 text-sm">{recipients[0].text}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TemplateDialog({ value, onClose }: { value: Template | null | "new"; onClose: () => void }) {
  const editing = value && value !== "new" ? value : null;
  const [name, setName] = useState("");
  const [category, setCategory] = useState("campanha");
  const [body, setBody] = useState("");
  const [active, setActive] = useState(true);
  const [pending, start] = useTransition();
  const [lastValue, setLastValue] = useState<typeof value>(null);
  if (value !== lastValue) {
    setLastValue(value);
    if (value) {
      setName(editing?.name ?? "");
      setCategory(editing?.category ?? "campanha");
      setBody(editing?.body ?? "");
      setActive(editing?.isActive ?? true);
    }
  }
  const preview = useMemo(() => fillTemplate(body, SAMPLE), [body]);

  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar modelo" : "Novo modelo"}</DialogTitle>
          <DialogDescription>Clique numa variável para inseri-la no texto.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nome">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Categoria">
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(categoryLabels).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="flex flex-wrap gap-1">
            {VARIABLES.map((v) => (
              <button key={v} type="button" onClick={() => setBody((b) => `${b}{{${v}}}`)} className="rounded-full border px-2 py-0.5 text-xs hover:bg-muted">
                {`{{${v}}}`}
              </button>
            ))}
          </div>
          <Field label="Texto">
            <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Prévia</p>
            <p className="whitespace-pre-wrap rounded-[10px] bg-muted p-3 text-sm">{preview || "—"}</p>
          </div>
          <label className="flex items-center justify-between text-sm">
            Modelo ativo
            <Switch checked={active} onCheckedChange={setActive} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await api.communication.saveTemplate({ id: editing?.id, name, category, body, isActive: active });
                if (r.ok) {
                  toast.success(r.message);
                  onClose();
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            Salvar modelo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
