"use client";

import { ArrowLeft, CalendarPlus, Check, CheckCircle2, Copy, Loader2, MessageCircle, UserRound } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { PhoneInput } from "@/web/components/common/masked-inputs";
import { Button } from "@/web/components/ui/button";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { Textarea } from "@/web/components/ui/textarea";
import { formatCurrency, formatDuration } from "@/shared/format";
import { downloadIcs } from "@/shared/ics";
import { cn } from "@/web/lib/utils";
import { whatsappLink } from "@/shared/whatsapp";
import type { PublicBookingPage } from "@/api/modules/booking/queries";
import { api } from "@/web/api/browser";

type Slot = { time: string; staffIds: string[] };
type Quote = { staffMemberId: string; durationMin: number; priceCents: number };

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function addDays(date: string, n: number) {
  return new Date(new Date(`${date}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
}

export type BookingPrefill = { fullName: string; whatsapp: string; email: string; marketing: boolean };

/**
 * Assistente de agendamento (página pública e portal do cliente).
 * No portal, `prefill` traz os dados do cliente e `initialServiceIds`/`initialStaffId` ("Agendar de novo")
 * levam direto para a escolha do horário.
 */
export function BookingWizard({
  page,
  initialServiceId,
  initialServiceIds,
  initialStaffId,
  prefill,
}: {
  page: PublicBookingPage;
  initialServiceId?: string;
  initialServiceIds?: string[];
  initialStaffId?: string | null;
  prefill?: BookingPrefill;
}) {
  const { organization: org, settings } = page;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const validInitial = (initialServiceIds ?? []).filter((id) => page.services.some((s) => s.id === id));
  const [step, setStep] = useState(validInitial.length ? 3 : 1);
  const [serviceIds, setServiceIds] = useState<string[]>(validInitial.length ? validInitial : initialServiceId ? [initialServiceId] : []);
  const [staffId, setStaffId] = useState<string | null>(
    validInitial.length && settings.allowChooseBarber && initialStaffId && page.staff.some((s) => s.id === initialStaffId) ? initialStaffId : null,
  );
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, startLoading] = useTransition();
  const [form, setForm] = useState({
    fullName: prefill?.fullName ?? "",
    whatsapp: prefill?.whatsapp ?? "",
    email: prefill?.email ?? "",
    notes: "",
    privacy: !!prefill,
    marketing: prefill?.marketing ?? false,
    website: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, startSubmit] = useTransition();
  const [done, setDone] = useState<null | { token: string; staffName: string; date: string; time: string; services: string[]; totalCents: number; durationMin: number }>(null);
  const [waitlistDone, setWaitlistDone] = useState(false);

  const chosen = page.services.filter((s) => serviceIds.includes(s.id));
  const eligibleStaff = page.staff.filter((s) => serviceIds.every((id) => s.serviceIds.includes(id)));
  const openWeekdays = new Set(page.openingHours.map((h) => h.weekday));
  const dates = useMemo(
    () => Array.from({ length: Math.min(settings.maxAdvanceDays, 30) + 1 }, (_, i) => addDays(today, i)),
    [today, settings.maxAdvanceDays],
  );
  const baseTotal = chosen.reduce((n, s) => n + s.priceCents, 0);
  const baseDuration = chosen.reduce((n, s) => n + s.durationMin, 0);
  const selectedQuote = staffId ? quotes.find((q) => q.staffMemberId === staffId) : undefined;
  const total = selectedQuote?.priceCents ?? baseTotal;
  const duration = selectedQuote?.durationMin ?? baseDuration;

  useEffect(() => {
    if (step !== 3 || !serviceIds.length) return;
    setSlots(null);
    setTime("");
    startLoading(async () => {
      const r = await api.booking.getPublicSlots({ slug: org.slug, serviceIds, staffMemberId: staffId, date });
      setSlots(r.slots);
      setQuotes(r.quotes ?? []);
    });
  }, [step, serviceIds, staffId, date, org.slug]);

  function toggleService(id: string) {
    setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setStaffId(null);
  }

  function submit() {
    const e: Record<string, string> = {};
    if (form.fullName.trim().length < 2) e.fullName = "Informe seu nome.";
    if (form.whatsapp.replace(/\D/g, "").length < 10) e.whatsapp = "Informe um WhatsApp válido com DDD.";
    if (!form.privacy) e.privacy = "Você precisa aceitar a política de privacidade.";
    setErrors(e);
    if (Object.keys(e).length) return;
    startSubmit(async () => {
      const r = await api.booking.createPublicBooking({
        slug: org.slug,
        serviceIds,
        staffMemberId: staffId,
        date,
        time,
        fullName: form.fullName,
        whatsapp: form.whatsapp,
        email: form.email,
        notes: form.notes,
        privacyConsent: form.privacy,
        marketingConsent: form.marketing,
        website: form.website,
      });
      if (r.ok) {
        setDone(r.data);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        if (r.fieldErrors) setErrors(r.fieldErrors);
        toast.error(r.error);
        if (r.error.includes("acabou de ser reservado")) setStep(3);
      }
    });
  }

  if (done) {
    const manageUrl = `${window.location.origin}/a/${done.token}`;
    const start = new Date(`${done.date}T${done.time}:00-03:00`);
    return (
      <div className="grid gap-5 text-center">
        <CheckCircle2 className="mx-auto size-14 text-success" />
        <div>
          <h2 className="font-display text-3xl">Agendamento confirmado!</h2>
          <p className="mt-2 text-muted-foreground">
            {done.services.join(" + ")} com <strong className="text-foreground">{done.staffName}</strong>
            <br />
            {done.date.split("-").reverse().join("/")} às {done.time} · {formatCurrency(done.totalCents)}
          </p>
          {settings.confirmationMessage && <p className="mt-3 text-sm">{settings.confirmationMessage}</p>}
        </div>
        <div className="grid gap-2 text-left">
          <Button
            variant="outline"
            onClick={() =>
              downloadIcs({
                title: `${done.services.join(" + ")} · ${org.name}`,
                description: `Com ${done.staffName}. Gerenciar: ${manageUrl}`,
                location: org.address,
                start,
                end: new Date(start.getTime() + done.durationMin * 60_000),
              })
            }
          >
            <CalendarPlus className="size-4" /> Adicionar à agenda
          </Button>
          <div className="rounded-[10px] border bg-muted/40 p-3 text-sm">
            <p className="font-medium">Salve este link para confirmar, reagendar ou cancelar:</p>
            <div className="mt-2 flex gap-2">
              <Input readOnly value={manageUrl} onFocus={(e) => e.currentTarget.select()} aria-label="Link de gerenciamento" />
              <Button
                variant="outline"
                size="icon"
                aria-label="Copiar link"
                onClick={async () => {
                  await navigator.clipboard.writeText(manageUrl);
                  toast.success("Link copiado.");
                }}
              >
                <Copy className="size-4" />
              </Button>
            </div>
          </div>
          {prefill ? (
            <Button asChild>
              <a href="/cliente">Voltar para o início</a>
            </Button>
          ) : (
            <div className="rounded-[10px] border border-dashed p-3 text-sm">
              <p className="font-medium">Quer agendar mais rápido da próxima vez?</p>
              <p className="text-muted-foreground">Crie sua conta para ver seu histórico, cartão fidelidade e agendar de novo com um toque.</p>
              <Button asChild variant="link" className="h-auto p-0">
                <a href={`/cliente/criar-conta?t=${encodeURIComponent(done.token)}`}>Criar minha conta</a>
              </Button>
            </div>
          )}
          {org.whatsapp && (
            <Button asChild variant="outline">
              <a href={whatsappLink(org.whatsapp, `Olá! Acabei de agendar ${done.services.join(" + ")} para ${done.date.split("-").reverse().join("/")} às ${done.time}.`)} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-4" /> Falar com a barbearia no WhatsApp
              </a>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5 pb-24">
      <ol className="flex gap-1" aria-label="Etapas">
        {[1, 2, 3, 4].map((n) => (
          <li key={n} className={cn("h-1.5 flex-1 rounded-full", n <= step ? "bg-primary" : "bg-border")} />
        ))}
      </ol>

      {step > 1 && (
        <button type="button" onClick={() => setStep((s) => s - 1)} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Voltar
        </button>
      )}

      {step === 1 && (
        <section className="grid gap-4">
          <h2 className="font-display text-2xl">Escolha os serviços</h2>
          {page.services.length === 0 && <p className="text-sm text-muted-foreground">Nenhum serviço disponível online no momento.</p>}
          {[...page.categories, { id: null as string | null, name: "Outros" }].map((cat) => {
            const list = page.services.filter((s) => s.categoryId === cat.id || (cat.id === null && !page.categories.some((c) => c.id === s.categoryId)));
            if (!list.length) return null;
            return (
              <div key={cat.id ?? "none"} className="grid gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{cat.name}</p>
                {list.map((s) => {
                  const on = serviceIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleService(s.id)}
                      aria-pressed={on}
                      className={cn(
                        "flex items-center gap-3 rounded-[14px] border bg-card p-3 text-left transition-colors",
                        on && "border-primary ring-1 ring-primary",
                      )}
                    >
                      {s.imageUrl && (
                        <span className="relative size-14 shrink-0 overflow-hidden rounded-[10px]">
                          <Image src={s.imageUrl} alt="" fill sizes="56px" className="object-cover" unoptimized />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{s.name}</span>
                        {s.description && <span className="block text-sm text-muted-foreground">{s.description}</span>}
                        <span className="block text-sm text-muted-foreground tabular-nums">{formatDuration(s.durationMin)}</span>
                      </span>
                      <span className="text-right font-semibold tabular-nums">
                        {s.priceFrom && <span className="block text-xs font-normal text-muted-foreground">a partir de</span>}
                        {formatCurrency(s.priceCents)}
                      </span>
                      <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border", on && "border-primary bg-primary text-primary-foreground")}>
                        {on && <Check className="size-4" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </section>
      )}

      {step === 2 && (
        <section className="grid gap-3">
          <h2 className="font-display text-2xl">Com quem?</h2>
          {!settings.allowChooseBarber ? (
            <p className="text-sm text-muted-foreground">A barbearia escolhe o profissional disponível.</p>
          ) : (
            <>
              <StaffOption name="Sem preferência" hint="O primeiro profissional livre" selected={staffId === null} onClick={() => setStaffId(null)} />
              {eligibleStaff.map((s) => (
                <StaffOption
                  key={s.id}
                  name={s.name}
                  hint={s.specialties.join(", ") || s.bio || ""}
                  photoUrl={s.photoUrl}
                  color={s.calendarColor}
                  selected={staffId === s.id}
                  onClick={() => setStaffId(s.id)}
                />
              ))}
              {eligibleStaff.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhum profissional realiza todos esses serviços juntos. Tente escolher menos serviços.</p>
              )}
            </>
          )}
        </section>
      )}

      {step === 3 && (
        <section className="grid gap-4">
          <h2 className="font-display text-2xl">Escolha o dia e o horário</h2>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {dates.map((d) => {
              const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
              const disabled = !openWeekdays.has(wd) || page.closedDates.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  disabled={disabled}
                  onClick={() => setDate(d)}
                  className={cn(
                    "flex w-14 shrink-0 flex-col items-center rounded-[12px] border bg-card py-2 text-sm",
                    date === d && "border-primary bg-primary text-primary-foreground",
                    disabled && "opacity-40",
                  )}
                >
                  <span className="text-xs">{d === today ? "Hoje" : WEEKDAYS[wd]}</span>
                  <span className="text-lg font-semibold tabular-nums">{d.slice(8)}</span>
                </button>
              );
            })}
          </div>
          {loading || slots === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Buscando horários…
            </p>
          ) : slots.length === 0 ? (
            <EmptyDay
              onNext={async () => {
                const next = await api.booking.getNextAvailableDate({ slug: org.slug, serviceIds, staffMemberId: staffId, fromDate: date });
                if (next) setDate(next);
                else toast.info("Não encontramos horários livres nos próximos dias.");
              }}
              onWaitlist={async (fullName, whatsapp) => {
                const r = await api.booking.joinPublicWaitlist({ slug: org.slug, date, serviceIds, staffMemberId: staffId, fullName, whatsapp });
                if (r.ok) {
                  toast.success(r.message);
                  setWaitlistDone(true);
                } else toast.error(r.error);
              }}
              waitlistDone={waitlistDone}
            />
          ) : (
            [
              { label: "Manhã", list: slots.filter((s) => s.time < "12:00") },
              { label: "Tarde", list: slots.filter((s) => s.time >= "12:00" && s.time < "18:00") },
              { label: "Noite", list: slots.filter((s) => s.time >= "18:00") },
            ]
              .filter((g) => g.list.length)
              .map((g) => (
                <div key={g.label} className="grid gap-2">
                  <p className="text-sm font-medium text-muted-foreground">{g.label}</p>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {g.list.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        onClick={() => setTime(s.time)}
                        className={cn(
                          "rounded-[10px] border bg-card py-2 text-sm font-medium tabular-nums hover:border-primary",
                          time === s.time && "border-primary bg-primary text-primary-foreground",
                        )}
                      >
                        {s.time}
                      </button>
                    ))}
                  </div>
                </div>
              ))
          )}
        </section>
      )}

      {step === 4 && (
        <section className="grid gap-4">
          <h2 className="font-display text-2xl">Seus dados</h2>
          <div className="rounded-[14px] border bg-card p-4 text-sm">
            <p className="font-medium">{chosen.map((s) => s.name).join(" + ")}</p>
            <p className="text-muted-foreground">
              {date.split("-").reverse().join("/")} às {time} ·{" "}
              {staffId ? page.staff.find((s) => s.id === staffId)?.name : "Sem preferência"} · {formatDuration(duration)} ·{" "}
              {formatCurrency(total)}
            </p>
          </div>
          <Field label="Nome" htmlFor="bk-name" error={errors.fullName} required>
            <Input id="bk-name" autoComplete="name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </Field>
          <Field label="WhatsApp" htmlFor="bk-phone" error={errors.whatsapp} required>
            <PhoneInput id="bk-phone" value={form.whatsapp} onChange={(v) => setForm({ ...form, whatsapp: v })} />
          </Field>
          <Field label="E-mail (opcional)" htmlFor="bk-email" error={errors.email}>
            <Input id="bk-email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Observação (opcional)" htmlFor="bk-notes">
            <Textarea id="bk-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          {/* Campo escondido contra robôs */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            className="hidden"
            value={form.website}
            onChange={(e) => setForm({ ...form, website: e.target.value })}
          />
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={form.privacy} onCheckedChange={(v) => setForm({ ...form, privacy: v === true })} className="mt-0.5" />
            <span>
              Concordo com o uso dos meus dados para este agendamento, conforme a{" "}
              <a href="/privacidade" target="_blank" className="font-medium underline">
                Política de privacidade
              </a>
              .{errors.privacy && <span className="block text-xs text-destructive">{errors.privacy}</span>}
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={form.marketing} onCheckedChange={(v) => setForm({ ...form, marketing: v === true })} className="mt-0.5" />
            <span>Quero receber lembretes de retorno e novidades da {org.name} pelo WhatsApp.</span>
          </label>
          <p className="text-xs text-muted-foreground">
            Você pode cancelar ou reagendar online até {settings.cancelDeadlineHours}h antes do horário.
          </p>
        </section>
      )}

      {/* Resumo fixo no rodapé */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1 text-sm">
            {chosen.length ? (
              <>
                <p className="truncate font-medium">{chosen.map((s) => s.name).join(" + ")}</p>
                <p className="text-muted-foreground tabular-nums">
                  {formatDuration(duration)} · {formatCurrency(total)}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">Escolha pelo menos um serviço</p>
            )}
          </div>
          {step < 4 ? (
            <Button
              size="lg"
              disabled={(step === 1 && !serviceIds.length) || (step === 2 && settings.allowChooseBarber && eligibleStaff.length === 0) || (step === 3 && !time)}
              onClick={() => {
                if (step === 1 && !settings.allowChooseBarber) setStep(3);
                else setStep((s) => s + 1);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              Continuar
            </Button>
          ) : (
            <Button size="lg" onClick={submit} disabled={submitting}>
              {submitting && <Loader2 className="size-4 animate-spin" />} Confirmar agendamento
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function StaffOption({
  name,
  hint,
  photoUrl,
  color,
  selected,
  onClick,
}: {
  name: string;
  hint: string;
  photoUrl?: string | null;
  color?: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn("flex items-center gap-3 rounded-[14px] border bg-card p-3 text-left", selected && "border-primary ring-1 ring-primary")}
    >
      <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full text-white" style={{ backgroundColor: color ?? "var(--muted)" }}>
        {photoUrl ? <Image src={photoUrl} alt="" fill sizes="48px" className="object-cover" unoptimized /> : <UserRound className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{name}</span>
        {hint && <span className="block truncate text-sm text-muted-foreground">{hint}</span>}
      </span>
      <span className={cn("flex size-6 items-center justify-center rounded-full border", selected && "border-primary bg-primary text-primary-foreground")}>
        {selected && <Check className="size-4" />}
      </span>
    </button>
  );
}

function EmptyDay({
  onNext,
  onWaitlist,
  waitlistDone,
}: {
  onNext: () => Promise<void>;
  onWaitlist: (name: string, phone: string) => Promise<void>;
  waitlistDone: boolean;
}) {
  const [pending, start] = useTransition();
  const [showWait, setShowWait] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  return (
    <div className="grid gap-3 rounded-[14px] border border-dashed bg-card p-5 text-center">
      <p className="font-medium">Nenhum horário disponível neste dia</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" disabled={pending} onClick={() => start(onNext)}>
          {pending && <Loader2 className="size-4 animate-spin" />} Ver próximo dia disponível
        </Button>
        {!waitlistDone && (
          <Button variant="ghost" onClick={() => setShowWait((v) => !v)}>
            Entrar na lista de espera
          </Button>
        )}
      </div>
      {showWait && !waitlistDone && (
        <div className="grid gap-2 text-left">
          <Input placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} aria-label="Seu nome" />
          <PhoneInput value={phone} onChange={setPhone} aria-label="Seu WhatsApp" />
          <Button disabled={pending} onClick={() => start(() => onWaitlist(name, phone))}>
            Avisar se liberar um horário
          </Button>
        </div>
      )}
      {waitlistDone && <p className="text-sm text-success">Você está na lista de espera deste dia.</p>}
    </div>
  );
}
