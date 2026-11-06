"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  Ban,
  CalendarPlus,
  Camera,
  CircleCheck,
  Combine,
  Crown,
  Eye,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Receipt,
  Star,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { Field } from "@/web/components/common/field";
import { StatusBadge } from "@/web/components/common/status-badge";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/web/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/web/components/ui/dropdown-menu";
import { Input } from "@/web/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/web/components/ui/tabs";
import { Textarea } from "@/web/components/ui/textarea";
import { useActionForm } from "@/web/hooks/use-action-form";
import { formatCurrency, formatDate, formatDateTime, formatPhone, formatRelative } from "@/shared/format";
import { whatsappLink } from "@/shared/whatsapp";
import { BEARD_FIELDS, HAIR_FIELDS, noteSchema, preferencesSchema, type NoteInput, type PreferencesInput } from "@/shared/schemas/clients";
import { ClientBadges, isBirthdaySoon } from "@/web/features/clients/components/client-badges";
import { ClientFormSheet, type ClientFormData } from "@/web/features/clients/components/client-form-sheet";
import { ClientPicker, type PickedClient } from "@/web/features/clients/components/client-picker";
import { api } from "@/web/api/browser";

const statusLabels: Record<string, { label: string; tone: "neutral" | "info" | "violet" | "gold" | "success" | "danger" }> = {
  scheduled: { label: "Agendado", tone: "neutral" },
  confirmed: { label: "Confirmado", tone: "info" },
  arrived: { label: "Cliente chegou", tone: "violet" },
  in_progress: { label: "Em atendimento", tone: "gold" },
  completed: { label: "Concluído", tone: "success" },
  no_show: { label: "Faltou", tone: "danger" },
  cancelled: { label: "Cancelado", tone: "neutral" },
};

type Props = {
  client: ClientFormData & {
    onlineBookingBlocked: boolean;
    noShowCount: number;
    visitsCount: number;
    totalSpentCents: number;
    lastVisitAt: Date | null;
    avgReturnDays: number | null;
    createdAt: Date;
  };
  stats: { returnDue: boolean; missing: boolean; expectedReturn: Date | null; isSubscriber: boolean };
  preferences: { hair: Record<string, string>; beard: Record<string, string>; sensitivities: string | null; notes: string | null } | null;
  photos: { id: string; url: string; kind: string; caption: string | null; createdAt: Date }[];
  notes: { id: string; content: string; type: string; createdAt: Date; authorName: string | null }[];
  history: {
    id: string;
    startsAt: Date;
    status: string;
    staffName: string | null;
    services: string[];
    orderTotal: number | null;
    orderNumber: number | null;
  }[];
  subscriptions: { id: string; planName: string; status: string; startedAt: string; currentPeriodEnd: string }[];
  loyalty: { stamps: number; rewardsAvailable: number } | null;
  reviews: { id: string; rating: number; comment: string | null; createdAt: Date }[];
  barbers: { id: string; fullName: string }[];
  showContact: boolean;
  perms: { edit: boolean; preferences: boolean; delete: boolean; schedule: boolean; orders: boolean; viewAs?: boolean };
};

export function ClientProfile(p: Props) {
  const router = useRouter();
  const { client } = p;
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [merging, setMerging] = useState(false);
  const ticket = client.visitsCount ? Math.round(client.totalSpentCents / client.visitsCount) : 0;
  const firstName = client.fullName.split(" ")[0];

  return (
    <div className="grid gap-6">
      <Link href="/app/clientes" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Clientes
      </Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{client.fullName}</h1>
            <ClientBadges
              isSubscriber={p.stats.isSubscriber}
              returnDue={p.stats.returnDue}
              missing={p.stats.missing}
              firstVisit={client.visitsCount === 0}
              blocked={client.onlineBookingBlocked}
              birthdayThisWeek={isBirthdaySoon(client.birthDate)}
            />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {[
              p.showContact && formatPhone(client.phoneWhatsapp),
              client.email,
              client.birthDate && `Nascimento ${client.birthDate.split("-").reverse().join("/")}`,
              `Cliente desde ${formatDate(client.createdAt)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {client.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {client.tags.map((t) => (
                <span key={t} className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {p.perms.schedule && (
            <Button asChild>
              <Link href={`/app/agenda?cliente=${client.id}`}>
                <CalendarPlus className="size-4" /> Agendar
              </Link>
            </Button>
          )}
          {p.perms.orders && (
            <Button asChild variant="outline">
              <Link href={`/app/comandas?nova=1&cliente=${client.id}`}>
                <Receipt className="size-4" /> Abrir comanda
              </Link>
            </Button>
          )}
          {p.showContact && (
            <Button asChild variant="outline">
              <a href={whatsappLink(client.phoneWhatsapp, `Olá, ${firstName}!`)} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-4" /> WhatsApp
              </a>
            </Button>
          )}
          {(p.perms.edit || p.perms.delete) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Mais ações">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {p.perms.edit && (
                  <DropdownMenuItem onSelect={() => setEditing(true)}>
                    <Pencil className="size-4" /> Editar dados
                  </DropdownMenuItem>
                )}
                {p.perms.edit && (
                  <DropdownMenuItem onSelect={() => setConfirmBlock(true)}>
                    {client.onlineBookingBlocked ? <CircleCheck className="size-4" /> : <Ban className="size-4" />}
                    {client.onlineBookingBlocked ? "Liberar agendamento online" : "Bloquear agendamento online"}
                  </DropdownMenuItem>
                )}
                {p.perms.viewAs && (
                  <DropdownMenuItem onSelect={() => void api.viewAs.startViewAs({ role: "client", clientId: client.id })}>
                    <Eye className="size-4" /> Ver portal do cliente
                  </DropdownMenuItem>
                )}
                {p.perms.delete && (
                  <>
                    <DropdownMenuItem onSelect={() => setMerging(true)}>
                      <Combine className="size-4" /> Mesclar com duplicado
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                      <Trash2 className="size-4" /> Excluir / anonimizar
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Visitas" value={String(client.visitsCount)} />
        <Stat label="Total gasto" value={formatCurrency(client.totalSpentCents)} />
        <Stat label="Ticket médio" value={formatCurrency(ticket)} />
        <Stat label="Frequência" value={client.avgReturnDays ? `a cada ${client.avgReturnDays} dias` : "—"} />
        <Stat label="Próxima visita prevista" value={p.stats.expectedReturn ? formatDate(p.stats.expectedReturn) : "—"} />
        <Stat label="Faltas" value={String(client.noShowCount)} tone={client.noShowCount >= 2 ? "danger" : undefined} />
      </div>

      <Tabs defaultValue="ficha">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="ficha">Ficha do corte</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
          <TabsTrigger value="clube">Clube e fidelidade</TabsTrigger>
          <TabsTrigger value="avaliacoes">Avaliações</TabsTrigger>
          <TabsTrigger value="linha">Linha do tempo</TabsTrigger>
        </TabsList>

        <TabsContent value="ficha" className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
          <PreferencesForm clientId={client.id} initial={p.preferences} canEdit={p.perms.preferences} />
          <PhotoGallery clientId={client.id} photos={p.photos} canEdit={p.perms.preferences} />
        </TabsContent>

        <TabsContent value="historico" className="mt-4">
          {p.history.length === 0 ? (
            <EmptyCard text="Nenhum atendimento ainda." />
          ) : (
            <Card className="divide-y p-0">
              {p.history.map((h) => (
                <div key={h.id} className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{h.services.join(" + ") || "Atendimento"}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDateTime(h.startsAt)} {h.staffName && `· com ${h.staffName}`}
                    </p>
                  </div>
                  <StatusBadge tone={statusLabels[h.status]?.tone}>{statusLabels[h.status]?.label}</StatusBadge>
                  {h.orderTotal !== null && (
                    <span className="text-sm font-medium tabular-nums">
                      {formatCurrency(h.orderTotal)} {h.orderNumber && <span className="text-muted-foreground">#{h.orderNumber}</span>}
                    </span>
                  )}
                </div>
              ))}
            </Card>
          )}
        </TabsContent>

        <TabsContent value="clube" className="mt-4 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Crown className="size-4 text-accent-text" /> Clube de assinatura
              </CardTitle>
            </CardHeader>
            <CardContent>
              {p.subscriptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Não é assinante do clube.</p>
              ) : (
                <ul className="grid gap-2 text-sm">
                  {p.subscriptions.map((s) => (
                    <li key={s.id} className="flex justify-between gap-2">
                      <span>{s.planName}</span>
                      <span className="text-muted-foreground">
                        {s.status === "active" ? `Ativa até ${s.currentPeriodEnd.split("-").reverse().join("/")}` : s.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cartão fidelidade</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {p.loyalty ? (
                <p>
                  {p.loyalty.stamps} selo(s) · {p.loyalty.rewardsAvailable} recompensa(s) disponível(is)
                </p>
              ) : (
                <p className="text-muted-foreground">Ainda sem selos.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="avaliacoes" className="mt-4">
          {p.reviews.length === 0 ? (
            <EmptyCard text="Nenhuma avaliação deste cliente." />
          ) : (
            <Card className="divide-y p-0">
              {p.reviews.map((r) => (
                <div key={r.id} className="p-4">
                  <p className="flex items-center gap-1 text-accent-text" aria-label={`${r.rating} estrelas`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={i < r.rating ? "size-4 fill-current" : "size-4 opacity-30"} />
                    ))}
                    <span className="ml-2 text-xs text-muted-foreground">{formatDate(r.createdAt)}</span>
                  </p>
                  {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}
                </div>
              ))}
            </Card>
          )}
        </TabsContent>

        <TabsContent value="linha" className="mt-4 grid gap-4">
          {p.perms.preferences && <NoteForm clientId={client.id} />}
          {p.notes.length === 0 ? (
            <EmptyCard text="Nenhuma anotação ainda." />
          ) : (
            <Card className="divide-y p-0">
              {p.notes.map((n) => (
                <div key={n.id} className="p-4">
                  <p className="whitespace-pre-wrap text-sm">{n.content}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {n.authorName ?? "Sistema"} · {formatRelative(n.createdAt)}
                  </p>
                </div>
              ))}
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {p.perms.edit && (
        <ClientFormSheet open={editing} onOpenChange={setEditing} client={client} barbers={p.barbers} showContact={p.showContact} />
      )}

      <ConfirmDialog
        open={confirmBlock}
        onOpenChange={setConfirmBlock}
        title={client.onlineBookingBlocked ? "Liberar agendamento online?" : "Bloquear agendamento online?"}
        description={
          client.onlineBookingBlocked
            ? "O cliente volta a poder agendar pela página da barbearia e o contador de faltas é zerado."
            : "O cliente não conseguirá agendar pela página; verá uma mensagem para falar com a barbearia no WhatsApp."
        }
        confirmLabel={client.onlineBookingBlocked ? "Liberar" : "Bloquear"}
        onConfirm={async () => {
          const r = await api.clients.setOnlineBookingBlocked(client.id, !client.onlineBookingBlocked);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Excluir ${client.fullName}?`}
        description={
          client.visitsCount > 0
            ? "Este cliente tem histórico. Os dados pessoais serão anonimizados (LGPD) e os números financeiros, mantidos. Esta ação não pode ser desfeita."
            : "O cadastro será removido. Esta ação não pode ser desfeita."
        }
        confirmLabel="Excluir cliente"
        destructive
        typeToConfirm={client.fullName}
        onConfirm={async () => {
          const r = await api.clients.deleteClient(client.id);
          if (r.ok) {
            toast.success(r.message);
            router.push("/app/clientes");
          } else toast.error(r.error);
        }}
      />

      <MergeDialog open={merging} onOpenChange={setMerging} main={{ id: client.id, fullName: client.fullName }} />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "danger" }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`mt-1 truncate font-semibold tabular-nums ${tone === "danger" ? "text-destructive" : ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function EmptyCard({ text }: { text: string }) {
  return (
    <Card>
      <CardContent className="p-8 text-center text-sm text-muted-foreground">{text}</CardContent>
    </Card>
  );
}

function PreferencesForm({
  clientId,
  initial,
  canEdit,
}: {
  clientId: string;
  initial: Props["preferences"];
  canEdit: boolean;
}) {
  const form = useForm<PreferencesInput>({
    resolver: zodResolver(preferencesSchema),
    defaultValues: {
      clientId,
      hair: Object.fromEntries(HAIR_FIELDS.map((f) => [f.key, initial?.hair?.[f.key] ?? ""])),
      beard: Object.fromEntries(BEARD_FIELDS.map((f) => [f.key, initial?.beard?.[f.key] ?? ""])),
      sensitivities: initial?.sensitivities ?? "",
      notes: initial?.notes ?? "",
    },
  });
  const { onSubmit, pending } = useActionForm(form, api.clients.savePreferences);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Como o cliente gosta</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <fieldset disabled={!canEdit} className="grid gap-4">
            <p className="text-sm font-medium">Cabelo</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {HAIR_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <Input placeholder={f.placeholder} {...form.register(`hair.${f.key}`)} />
                </Field>
              ))}
            </div>
            <p className="text-sm font-medium">Barba</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {BEARD_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <Input placeholder={f.placeholder} {...form.register(`beard.${f.key}`)} />
                </Field>
              ))}
            </div>
            <Field label="Sensibilidades" hint="Pele sensível, alergias, cuidados especiais.">
              <Input {...form.register("sensitivities")} />
            </Field>
            <Field label="Observações do corte">
              <Textarea rows={3} {...form.register("notes")} />
            </Field>
          </fieldset>
          {canEdit && (
            <div className="flex justify-end">
              <SubmitButton loading={pending}>Salvar ficha</SubmitButton>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

const kindLabels: Record<string, string> = { before: "Antes", after: "Depois", reference: "Referência" };

function PhotoGallery({ clientId, photos, canEdit }: { clientId: string; photos: Props["photos"]; canEdit: boolean }) {
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<"before" | "after" | "reference">("after");
  const [toRemove, setToRemove] = useState<string | null>(null);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Fotos do corte</CardTitle>
        {canEdit && (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-1.5 text-sm font-medium hover:bg-muted">
            <Camera className="size-4" /> {pending ? "Enviando…" : "Adicionar"}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              disabled={pending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                const data = new FormData();
                data.append("file", file);
                data.append("clientId", clientId);
                data.append("kind", kind);
                start(async () => {
                  const r = await api.clients.uploadClientPhoto(data);
                  if (r.ok) toast.success(r.message);
                  else toast.error(r.error);
                });
              }}
            />
          </label>
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        {canEdit && (
          <div className="flex gap-1" role="radiogroup" aria-label="Tipo da próxima foto">
            {(["before", "after", "reference"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`rounded-full border px-3 py-1 text-xs ${kind === k ? "border-primary bg-primary-soft font-medium" : ""}`}
              >
                {kindLabels[k]}
              </button>
            ))}
          </div>
        )}
        {photos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem fotos ainda. Tire uma foto do corte pelo celular.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {photos.map((ph) => (
              <figure key={ph.id} className="group relative overflow-hidden rounded-[10px] border">
                <div className="relative aspect-square">
                  <Image src={ph.url} alt={`Foto ${kindLabels[ph.kind]}`} fill sizes="180px" className="object-cover" unoptimized />
                </div>
                <figcaption className="flex items-center justify-between px-2 py-1 text-xs">
                  <span>
                    {kindLabels[ph.kind]} · {formatDate(ph.createdAt)}
                  </span>
                  {canEdit && (
                    <button type="button" onClick={() => setToRemove(ph.id)} aria-label="Remover foto" className="text-muted-foreground hover:text-destructive">
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </CardContent>
      <ConfirmDialog
        open={!!toRemove}
        onOpenChange={(o) => !o && setToRemove(null)}
        title="Remover esta foto?"
        description="A foto sai da ficha do cliente."
        confirmLabel="Remover"
        destructive
        onConfirm={async () => {
          if (!toRemove) return;
          const r = await api.clients.deleteClientPhoto(toRemove);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        }}
      />
    </Card>
  );
}

function NoteForm({ clientId }: { clientId: string }) {
  const form = useForm<NoteInput>({ resolver: zodResolver(noteSchema), defaultValues: { clientId, content: "" } });
  const { onSubmit, pending } = useActionForm(form, api.clients.addClientNote, { onSuccess: () => form.reset({ clientId, content: "" }) });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-2">
      <Textarea rows={2} placeholder="Adicionar anotação (ex.: ligou para remarcar, prefere horário de almoço…)" {...form.register("content")} />
      {form.formState.errors.content && <p className="text-xs text-destructive">{form.formState.errors.content.message}</p>}
      <div className="flex justify-end">
        <SubmitButton loading={pending} size="sm">
          Adicionar anotação
        </SubmitButton>
      </div>
    </form>
  );
}

function MergeDialog({
  open,
  onOpenChange,
  main,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  main: { id: string; fullName: string };
}) {
  const [duplicate, setDuplicate] = useState<PickedClient | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setDuplicate(null);
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mesclar cadastro duplicado</DialogTitle>
          <DialogDescription>
            Escolha o cadastro repetido. Todo o histórico dele (atendimentos, comandas, fotos, assinatura, selos) vem para{" "}
            <strong>{main.fullName}</strong> e o duplicado é removido.
          </DialogDescription>
        </DialogHeader>
        <ClientPicker value={duplicate} onChange={setDuplicate} allowCreate={false} excludeId={main.id} />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!duplicate || pending}
            onClick={() =>
              start(async () => {
                if (!duplicate) return;
                const r = await api.clients.mergeClients(main.id, duplicate.id);
                if (r.ok) {
                  toast.success(r.message);
                  onOpenChange(false);
                  setDuplicate(null);
                } else toast.error(r.error);
              })
            }
          >
            Mesclar cadastros
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
