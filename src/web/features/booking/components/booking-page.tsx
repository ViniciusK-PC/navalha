"use client";

import { AtSign, Clock, Crown, MapPin, MessageCircle, Star } from "lucide-react";
import Image from "next/image";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { PhoneInput } from "@/web/components/common/masked-inputs";
import { Button } from "@/web/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Input } from "@/web/components/ui/input";
import { formatCurrency } from "@/shared/format";
import { weekdayLabels } from "@/shared/i18n/pt-BR";
import { cn } from "@/web/lib/utils";
import { whatsappLink } from "@/shared/whatsapp";
import type { PublicBookingPage } from "@/api/modules/booking/queries";
import { BookingWizard } from "@/web/features/booking/components/booking-wizard";
import { api } from "@/web/api/browser";

function isOpenNow(hours: PublicBookingPage["openingHours"]): boolean {
  const now = new Date();
  const wd = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })).getDay();
  const hm = now.toLocaleTimeString("en-GB", { timeZone: "America/Sao_Paulo", hour12: false }).slice(0, 5);
  return hours.some((h) => h.weekday === wd && h.startTime <= hm && hm < h.endTime);
}

export function BookingPage({ page }: { page: PublicBookingPage }) {
  const { organization: org } = page;
  const [booking, setBooking] = useState(false);
  const [planFor, setPlanFor] = useState<PublicBookingPage["plans"][number] | null>(null);
  const open = isOpenNow(page.openingHours);

  if (booking) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-6">
        <Header page={page} compact />
        <div className="mt-6">
          <BookingWizard page={page} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl pb-28">
      <div className="relative h-40 bg-sidebar sm:h-52">
        {org.coverUrl && <Image src={org.coverUrl} alt="" fill className="object-cover opacity-80" unoptimized priority />}
      </div>
      <div className="px-4">
        <Header page={page} />
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium", open ? "bg-success-soft text-success" : "bg-muted text-muted-foreground")}>
            <Clock className="size-3.5" /> {open ? "Aberto agora" : "Fechado agora"}
          </span>
          {page.rating && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 font-medium text-accent-text">
              <Star className="size-3.5 fill-current" /> {page.rating.average.toFixed(1).replace(".", ",")} ({page.rating.total} avaliações)
            </span>
          )}
        </div>
        {org.description && <p className="mt-4 text-[15px] text-muted-foreground">{org.description}</p>}

        {!page.settings.onlineBookingEnabled ? (
          <div className="mt-6 rounded-[14px] border bg-card p-5 text-center">
            <p className="font-medium">O agendamento online está pausado no momento.</p>
            {org.whatsapp && (
              <Button asChild className="mt-3">
                <a href={whatsappLink(org.whatsapp, "Olá! Gostaria de agendar um horário.")} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="size-4" /> Agendar pelo WhatsApp
                </a>
              </Button>
            )}
          </div>
        ) : null}

        <section className="mt-8">
          <h2 className="font-display text-2xl">Serviços</h2>
          <ul className="mt-3 divide-y rounded-[14px] border bg-card">
            {page.services.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 p-3">
                <span>
                  <span className="block font-medium">{s.name}</span>
                  {s.description && <span className="block text-sm text-muted-foreground">{s.description}</span>}
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums">
                  {s.priceFrom && <span className="block text-xs text-muted-foreground">a partir de</span>}
                  <span className="font-semibold">{formatCurrency(s.priceCents)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {page.staff.length > 0 && (
          <section className="mt-8">
            <h2 className="font-display text-2xl">Equipe</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {page.staff.map((s) => (
                <div key={s.id} className="rounded-[14px] border bg-card p-3 text-center">
                  <span className="relative mx-auto flex size-16 items-center justify-center overflow-hidden rounded-full text-lg font-semibold text-white" style={{ backgroundColor: s.calendarColor }}>
                    {s.photoUrl ? <Image src={s.photoUrl} alt="" fill sizes="64px" className="object-cover" unoptimized /> : s.name.slice(0, 1)}
                  </span>
                  <p className="mt-2 font-medium">{s.name}</p>
                  {s.specialties.length > 0 && <p className="text-xs text-muted-foreground">{s.specialties.join(", ")}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {page.plans.length > 0 && (
          <section className="mt-8">
            <h2 className="font-display text-2xl">Clube de assinatura</h2>
            <div className="mt-3 grid gap-3">
              {page.plans.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-[14px] border bg-card p-4">
                  <Crown className="size-5 shrink-0 text-accent-text" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{p.name}</p>
                    {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums">{formatCurrency(p.priceCents)}/mês</p>
                    <Button size="sm" variant="outline" className="mt-1" onClick={() => setPlanFor(p)}>
                      Quero assinar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {page.reviews.length > 0 && (
          <section className="mt-8">
            <h2 className="font-display text-2xl">Avaliações</h2>
            <div className="mt-3 grid gap-3">
              {page.reviews.map((r, i) => (
                <div key={i} className="rounded-[14px] border bg-card p-4">
                  <p className="flex gap-0.5 text-accent-text" aria-label={`${r.rating} estrelas`}>
                    {Array.from({ length: 5 }).map((_, j) => (
                      <Star key={j} className={j < r.rating ? "size-4 fill-current" : "size-4 opacity-25"} />
                    ))}
                  </p>
                  {r.comment && <p className="mt-2 text-sm">{r.comment}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mt-8">
          <h2 className="font-display text-2xl">Localização e horários</h2>
          <div className="mt-3 grid gap-3 rounded-[14px] border bg-card p-4 text-sm">
            {org.address && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${org.name} ${org.address}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 hover:underline"
              >
                <MapPin className="mt-0.5 size-4 shrink-0" /> {org.address}
              </a>
            )}
            <ul className="grid gap-1">
              {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
                const rows = page.openingHours.filter((h) => h.weekday === wd).sort((a, b) => a.startTime.localeCompare(b.startTime));
                return (
                  <li key={wd} className="flex justify-between gap-4">
                    <span>{weekdayLabels[wd]}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {rows.length ? rows.map((r) => `${r.startTime}–${r.endTime}`).join(" · ") : "Fechado"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>

      {page.settings.onlineBookingEnabled && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur">
          <div className="mx-auto flex max-w-2xl gap-2 px-4 py-3">
            <Button size="lg" className="flex-1" onClick={() => setBooking(true)}>
              Agendar horário
            </Button>
            {org.whatsapp && (
              <Button asChild size="lg" variant="outline" aria-label="WhatsApp da barbearia">
                <a href={whatsappLink(org.whatsapp, "Olá!")} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="size-5" />
                </a>
              </Button>
            )}
          </div>
        </div>
      )}

      <SubscribeDialog plan={planFor} slug={org.slug} onClose={() => setPlanFor(null)} />
    </div>
  );
}

function Header({ page, compact }: { page: PublicBookingPage; compact?: boolean }) {
  const { organization: org } = page;
  return (
    <div className={cn("flex items-end gap-4", !compact && "-mt-10")}>
      <span className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-[18px] border-4 border-background bg-sidebar font-display text-2xl text-white">
        {org.logoUrl ? <Image src={org.logoUrl} alt="" fill sizes="80px" className="object-cover" unoptimized /> : org.name.slice(0, 1)}
      </span>
      <div className="min-w-0 pb-1">
        <h1 className="font-display text-3xl leading-tight">{org.name}</h1>
        <div className="mt-1 flex flex-wrap gap-3 text-sm text-muted-foreground">
          {org.instagram && (
            <a href={`https://instagram.com/${org.instagram.replace(/^@/, "")}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">
              <AtSign className="size-4" /> {org.instagram.startsWith("@") ? org.instagram : `@${org.instagram}`}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function SubscribeDialog({ plan, slug, onClose }: { plan: PublicBookingPage["plans"][number] | null; slug: string; onClose: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assinar o {plan?.name}</DialogTitle>
          <DialogDescription>Deixe seu contato e a barbearia fala com você pelo WhatsApp para finalizar.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Input placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} aria-label="Seu nome" />
          <PhoneInput value={phone} onChange={setPhone} aria-label="Seu WhatsApp" />
        </div>
        <DialogFooter>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                if (!plan) return;
                const r = await api.booking.requestSubscription({ slug, planId: plan.id, fullName: name, whatsapp: phone });
                if (r.ok) {
                  toast.success(r.message);
                  onClose();
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            Enviar pedido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
