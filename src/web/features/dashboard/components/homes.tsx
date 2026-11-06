import { Cake, Lock, PackageX, Wallet } from "lucide-react";
import Link from "next/link";
import { BarsChart } from "@/web/components/charts/charts";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import type { AppContext } from "@/web/lib/session";
import { formatCurrency, formatDate, formatTime } from "@/shared/format";
import { canBlockOwnTime, canSeeClientContact } from "@/shared/permissions";
import type { QueueItem } from "@/api/modules/communication/queries";
import type { getAdminHome, getBarberHome, getDeskHome } from "@/api/modules/dashboard/pages";
import type { todayAppointments } from "@/api/modules/dashboard/queries";
import { BEARD_FIELDS, HAIR_FIELDS } from "@/shared/schemas/clients";
import { appointmentStatusLabels, appointmentStatusTone } from "@/shared/schemas/scheduling";
import { AppointmentQuickActions, RemindersButton, WhatsAppButton } from "@/web/features/dashboard/components/quick-buttons";
import { Heatmap, KpiCard, Panel } from "@/web/features/dashboard/components/widgets";

const percent = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
const stars = (v: number | null) => (v === null ? "—" : `${v.toFixed(1).replace(".", ",")} ★`);
const minutesSince = (d: Date) => Math.max(0, Math.round((Date.now() - d.getTime()) / 60_000));

type Appt = Awaited<ReturnType<typeof todayAppointments>>[number];
type AdminData = Awaited<ReturnType<typeof getAdminHome>>;
type DeskData = Awaited<ReturnType<typeof getDeskHome>>;
type BarberData = Awaited<ReturnType<typeof getBarberHome>>;

function AgendaList({ items, canOrder, showStaff = true, contact }: { items: Appt[]; canOrder: boolean; showStaff?: boolean; contact: Map<string, QueueItem> }) {
  const upcoming = items.filter((a) => !["completed", "no_show"].includes(a.status));
  if (!upcoming.length) return <p className="text-sm text-muted-foreground">Nenhum atendimento pendente hoje.</p>;
  return (
    <ul className="divide-y">
      {upcoming.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div className="min-w-0">
            <p className="text-sm font-medium">
              <span className="tabular-nums">{formatTime(a.startsAt)}</span> · {a.clientName}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {a.services}
              {showStaff && ` · ${a.staffName.split(" ")[0]}`}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <StatusBadge tone={appointmentStatusTone[a.status]}>{appointmentStatusLabels[a.status]}</StatusBadge>
            <AppointmentQuickActions appointmentId={a.id} status={a.status} orderId={a.orderId} canOrder={canOrder} />
            {contact.get(a.id) && <WhatsAppButton item={contact.get(a.id)!} size="icon" />}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Mensagem rápida para o cliente de um agendamento de hoje (sem modelo: só abre a conversa). */
function contactMap(items: Appt[], enabled: boolean): Map<string, QueueItem> {
  if (!enabled) return new Map();
  return new Map(
    items
      .filter((a) => !a.phone.startsWith("avulso-"))
      .map((a) => [a.id, { key: a.id, clientId: a.clientId, clientName: a.clientName, phone: a.phone, text: "", templateId: null }]),
  );
}

function ConfirmationsPanel({ tomorrow }: { tomorrow: QueueItem[] }) {
  return (
    <Panel title="Confirmações de amanhã" action={<RemindersButton items={tomorrow} />}>
      {tomorrow.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todos os clientes de amanhã já foram lembrados.</p>
      ) : (
        <ul className="grid gap-1 text-sm">
          {tomorrow.slice(0, 6).map((i) => (
            <li key={i.key} className="flex justify-between gap-2">
              <span>{i.clientName}</span>
              <span className="text-muted-foreground">{i.detail?.split(" · ")[0].split(" às ")[1]}</span>
            </li>
          ))}
          {tomorrow.length > 6 && <li className="text-xs text-muted-foreground">e mais {tomorrow.length - 6}…</li>}
        </ul>
      )}
    </Panel>
  );
}

function BirthdaysPanel({ ctx, list, items }: { ctx: AppContext; list: AdminData["birthdays"]; items: QueueItem[] }) {
  return (
    <Panel title="Aniversariantes da semana">
      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ninguém faz aniversário nos próximos 7 dias.</p>
      ) : (
        <ul className="grid gap-1 text-sm">
          {list.map((c) => {
            const item = items.find((i) => i.clientId === c.id);
            return (
              <li key={c.id} className="flex items-center justify-between gap-2">
                <Link href={`/app/clientes/${c.id}`} className="flex items-center gap-2 hover:underline">
                  <Cake className="size-4 text-primary" /> {c.fullName}
                </Link>
                <span className="flex items-center gap-1 text-muted-foreground">
                  {c.birthDate!.slice(8)}/{c.birthDate!.slice(5, 7)}
                  {item && canSeeClientContact(ctx.role, ctx.settings) && <WhatsAppButton item={item} size="icon" />}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function CashPanel({ cash }: { cash: AdminData["cash"] }) {
  return (
    <Panel title="Caixa" action={<Link href="/app/caixa" className="text-sm text-accent-text hover:underline">Abrir</Link>}>
      {!cash ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Wallet className="size-4" /> Caixa fechado.
        </p>
      ) : (
        <div className="grid gap-1 text-sm">
          <p className="text-muted-foreground">
            Aberto em {formatDate(cash.openedAt)} às {formatTime(cash.openedAt)}
          </p>
          {cash.byMethod.length === 0 && <p className="text-muted-foreground">Nenhum recebimento ainda.</p>}
          {cash.byMethod.map((m) => (
            <p key={m.name} className="flex justify-between">
              <span>{m.name}</span>
              <span className="tabular-nums">{formatCurrency(m.total)}</span>
            </p>
          ))}
          {cash.byMethod.length > 1 && (
            <p className="flex justify-between border-t pt-1 font-medium">
              <span>Total</span>
              <span className="tabular-nums">{formatCurrency(cash.byMethod.reduce((a, m) => a + m.total, 0))}</span>
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}

export function AdminHome({ ctx, data }: { ctx: AppContext; data: AdminData }) {
  const { kpis: k, chairs, appts, radar, stock, charts, dueMsgs, goneMsgs } = data;

  return (
    <>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Faturamento hoje" value={formatCurrency(k.revenueToday)} current={k.revenueToday} base={k.revenueTodayBase} baseLabel="vs. média do mesmo dia" href="/app/financeiro" />
        <KpiCard label="Faturamento do mês" value={formatCurrency(k.revenueMonth)} current={k.revenueMonth} base={k.revenueMonthBase} baseLabel="vs. mês passado até hoje" href="/app/financeiro" />
        <KpiCard label="Atendimentos hoje" value={`${k.apptsDone} / ${k.apptsTotal}`} hint="concluídos / agendados" href="/app/agenda" />
        <KpiCard label="Ticket médio (mês)" value={formatCurrency(k.ticket)} />
        <KpiCard label="Ocupação da agenda" value={percent(k.occupancyToday)} hint={`Semana: ${percent(k.occupancyWeek)}`} />
        <KpiCard label="Taxa de faltas (30 dias)" value={percent(k.noShowRate)} />
        <KpiCard label="Assinantes ativos" value={String(k.subscribers)} hint={`Receita recorrente: ${formatCurrency(k.mrr)}/mês`} href="/app/clube" />
        <KpiCard label="Nota média (30 dias)" value={stars(k.rating)} hint={`${k.ratingCount} avaliação(ões)`} href="/app/avaliacoes" />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Panel title="Agora na barbearia">
          {chairs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Cadastre os barbeiros em Equipe.</p>
          ) : (
            <ul className="grid gap-2">
              {chairs.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 rounded-[10px] border p-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{c.name}</p>
                    {c.current ? (
                      <p className="truncate text-xs text-muted-foreground">
                        {c.current.clientName} · {c.current.services} · há {minutesSince(c.current.startedAt)} min
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">{c.next ? `Próximo: ${c.next.clientName} às ${formatTime(c.next.startsAt)}` : "Sem próximos clientes hoje"}</p>
                    )}
                  </div>
                  <StatusBadge tone={c.current ? "gold" : "success"}>{c.current ? "Atendendo" : "Livre"}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Próximos atendimentos de hoje" action={<Link href="/app/agenda" className="text-sm text-accent-text hover:underline">Agenda</Link>}>
          <AgendaList items={appts} canOrder contact={contactMap(appts, true)} />
        </Panel>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <ConfirmationsPanel tomorrow={data.tomorrow} />
        <Panel title="Radar de retorno" className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                { title: "Para voltar esta semana", list: radar.due, msgs: dueMsgs },
                { title: "Sumidos", list: radar.gone, msgs: goneMsgs },
              ] as const
            ).map((g) => (
              <div key={g.title}>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{g.title}</p>
                {g.list.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Ninguém por aqui.</p>
                ) : (
                  <ul className="grid gap-1 text-sm">
                    {g.list.map((c) => {
                      const item = g.msgs.find((m) => m.clientId === c.id);
                      return (
                        <li key={c.id} className="flex items-center justify-between gap-2">
                          <Link href={`/app/clientes/${c.id}`} className="min-w-0 truncate hover:underline">
                            {c.fullName}
                            <span className="block text-xs text-muted-foreground">Última visita: {c.lastVisitAt ? formatDate(c.lastVisitAt) : "—"}</span>
                          </Link>
                          {item && <WhatsAppButton item={item} label="Chamar" />}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Panel title="Estoque baixo" action={<Link href="/app/produtos" className="text-sm text-accent-text hover:underline">Produtos</Link>}>
          {stock.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum produto abaixo do mínimo.</p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {stock.map((p) => (
                <li key={p.id} className="flex justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <PackageX className="size-4 text-destructive" /> {p.name}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {p.stock} / mín. {p.minStock}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <BirthdaysPanel ctx={ctx} list={data.birthdays} items={data.birthdayMessages} />
        <CashPanel cash={data.cash} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Panel title="Faturamento dos últimos 30 dias" className="lg:col-span-2">
          <BarsChart
            data={charts.revenue30}
            xKey="dia"
            money
            stacked
            series={[
              { key: "Serviços", label: "Serviços" },
              { key: "Produtos", label: "Produtos" },
              { key: "Clube", label: "Clube" },
            ]}
          />
        </Panel>
        <Panel title="Movimento por dia e horário (60 dias)">
          <Heatmap cells={charts.heat} />
        </Panel>
        <Panel title="Ranking de barbeiros (mês)">
          {charts.ranking.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sem atendimentos fechados neste mês.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Barbeiro</TableHead>
                  <TableHead className="text-right">Faturamento</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Atend.</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Ticket</TableHead>
                  <TableHead className="text-right">Nota</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charts.ranking.map((r) => (
                  <TableRow key={r.name}>
                    <TableCell>{r.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCurrency(r.revenue)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{r.visits}</TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatCurrency(r.ticket)}</TableCell>
                    <TableCell className="text-right">{stars(r.rating)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      </section>
    </>
  );
}

export function DeskHome({ ctx, data }: { ctx: AppContext; data: DeskData }) {
  const { appts, counters } = data;
  const done = appts.filter((a) => a.status === "completed").length;
  return (
    <>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Atendimentos hoje" value={`${done} / ${appts.filter((a) => a.status !== "no_show").length}`} hint="concluídos / agendados" href="/app/agenda" />
        <KpiCard label="Fila de chegada" value={String(counters.queue)} hint="aguardando" href="/app/fila" />
        <KpiCard label="Comandas abertas" value={String(counters.openOrders)} hint={formatCurrency(counters.openTotal)} href="/app/comandas" />
        <KpiCard label="Faltas hoje" value={String(appts.filter((a) => a.status === "no_show").length)} />
      </section>
      <section className="grid gap-4 lg:grid-cols-3">
        <Panel title="Agenda de hoje" className="lg:col-span-2" action={<Link href="/app/agenda" className="text-sm text-accent-text hover:underline">Agenda completa</Link>}>
          <AgendaList items={appts} canOrder contact={contactMap(appts, true)} />
        </Panel>
        <div className="grid content-start gap-4">
          <CashPanel cash={data.cash} />
          <ConfirmationsPanel tomorrow={data.tomorrow} />
          <BirthdaysPanel ctx={ctx} list={data.birthdays} items={data.birthdayMessages} />
        </div>
      </section>
    </>
  );
}

const prefLabels: Record<string, string> = Object.fromEntries([...HAIR_FIELDS, ...BEARD_FIELDS].map((f) => [f.key, f.label]));

export function BarberHome({ ctx, data }: { ctx: AppContext; data: BarberData }) {
  const { day } = data;
  if (!day) {
    return <p className="text-sm text-muted-foreground">Seu login ainda não está ligado a um profissional da equipe. Fale com a administração.</p>;
  }
  const n = day.numbers;
  const next = day.next;
  const contact = canSeeClientContact(ctx.role, ctx.settings);
  const prefs = next?.card ? [...Object.entries(next.card.hair), ...Object.entries(next.card.beard)].filter(([, v]) => v) : [];

  return (
    <>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Atendimentos hoje" value={`${n.done} / ${n.total}`} hint="concluídos / agendados" />
        <KpiCard label="Comissão de hoje" value={formatCurrency(n.commissionToday)} hint="já lançada nas comandas" href="/app/comissoes" />
        <KpiCard label="Comissão do mês" value={formatCurrency(n.commissionMonth)} href="/app/comissoes" />
        <KpiCard label="Minha nota (90 dias)" value={stars(n.rating)} hint={`${n.ratingCount} avaliação(ões)`} href="/app/avaliacoes" />
      </section>

      <section className="grid gap-4 lg:grid-cols-5">
        <Panel title={next?.status === "in_progress" ? "Em atendimento" : "Próximo cliente"} className="lg:col-span-2">
          {!next ? (
            <p className="text-sm text-muted-foreground">Nenhum cliente pendente hoje. Bom descanso!</p>
          ) : (
            <div className="grid gap-3 text-sm">
              <div className="flex items-start gap-3">
                {next.card?.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={next.card.photoUrl} alt="Último corte" className="size-16 rounded-[10px] object-cover" />
                )}
                <div>
                  <Link href={`/app/clientes/${next.clientId}`} className="text-base font-semibold hover:underline">
                    {next.clientName}
                  </Link>
                  <p className="text-muted-foreground">
                    {formatTime(next.startsAt)} · {next.services}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {next.card?.subscriber && <StatusBadge tone="gold">Assinante</StatusBadge>}
                    <StatusBadge>{next.card?.visits ?? 0} visita(s)</StatusBadge>
                  </div>
                </div>
              </div>
              {prefs.length > 0 && (
                <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-muted p-2.5">
                  {prefs.map(([k, v]) => (
                    <p key={k}>
                      <span className="text-muted-foreground">{prefLabels[k] ?? k}:</span> {v}
                    </p>
                  ))}
                </div>
              )}
              {next.card?.sensitivities && <p className="text-destructive">Atenção: {next.card.sensitivities}</p>}
              {(next.card?.prefNotes || next.card?.notes) && <p className="text-muted-foreground">{next.card.prefNotes || next.card.notes}</p>}
              {next.card && next.card.history.length > 0 && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Últimos atendimentos</p>
                  <ul>
                    {next.card.history.map((h, i) => (
                      <li key={i}>
                        {formatDate(h.date)} · {h.services} · {h.staffName.split(" ")[0]}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <AppointmentQuickActions appointmentId={next.id} status={next.status} orderId={next.orderId} canOrder />
            </div>
          )}
        </Panel>
        <Panel
          title="Minha agenda de hoje"
          className="lg:col-span-3"
          action={
            canBlockOwnTime(ctx.role, ctx.settings) && (
              <Button asChild size="sm" variant="outline">
                <Link href="/app/agenda?bloquear=1">
                  <Lock className="size-4" /> Bloquear horário
                </Link>
              </Button>
            )
          }
        >
          <AgendaList items={day.appointments} canOrder showStaff={false} contact={contactMap(day.appointments, contact)} />
        </Panel>
      </section>
    </>
  );
}
