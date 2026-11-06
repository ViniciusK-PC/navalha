"use client";

import { CheckCircle2, Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/web/components/common/logo";
import { Button } from "@/web/components/ui/button";
import { formatCurrency } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { annualCents, SAAS_PLANS } from "@/shared/saas-plans";
import { DEMO_BOOKING } from "@/web/features/marketing/marketing";

const NAV = [
  { href: "#funcionalidades", label: "Funcionalidades" },
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#precos", label: "Preços" },
  { href: "#duvidas", label: "Dúvidas" },
];

export function LandingHeader({ loggedIn }: { loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/" aria-label="Navalha — início">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-6 text-sm md:flex" aria-label="Principal">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="text-muted-foreground hover:text-foreground">
              {n.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {loggedIn ? (
            <Button asChild>
              <Link href="/app">Abrir o painel</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link href="/entrar">Entrar</Link>
              </Button>
              <Button asChild>
                <Link href="/cadastro">Testar grátis</Link>
              </Button>
            </>
          )}
        </div>
        <Button size="icon" variant="ghost" className="md:hidden" aria-label={open ? "Fechar menu" : "Abrir menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </Button>
      </div>
      {open && (
        <div className="border-t bg-background px-4 pb-4 md:hidden">
          <nav className="grid py-2" aria-label="Principal">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setOpen(false)} className="py-2.5 text-sm">
                {n.label}
              </a>
            ))}
          </nav>
          <div className="grid gap-2">
            {loggedIn ? (
              <Button asChild>
                <Link href="/app">Abrir o painel</Link>
              </Button>
            ) : (
              <>
                <Button asChild>
                  <Link href="/cadastro">Testar grátis</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/entrar">Entrar</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

/** Mini demonstração do agendamento (dados ilustrativos). */
export function BookingDemo() {
  const [service, setService] = useState(0);
  const [barber, setBarber] = useState(0);
  const [time, setTime] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const s = DEMO_BOOKING.services[service];

  if (done) {
    return (
      <div className="grid justify-items-center gap-3 py-8 text-center">
        <CheckCircle2 className="size-12 text-success" />
        <p className="font-display text-2xl">Agendamento confirmado!</p>
        <p className="text-sm text-muted-foreground">
          {s.name} com {DEMO_BOOKING.barbers[barber]} às {time}
          <br />O lembrete chega no WhatsApp na véspera.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setDone(false);
            setTime(null);
          }}
        >
          Testar de novo
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">1. Serviço</p>
        <div className="grid gap-2">
          {DEMO_BOOKING.services.map((x, i) => (
            <button
              key={x.name}
              type="button"
              onClick={() => setService(i)}
              className={cn("flex items-center justify-between rounded-[12px] border px-3 py-2.5 text-left text-sm", i === service && "border-primary bg-primary-soft")}
            >
              <span className="font-medium">{x.name}</span>
              <span className="text-muted-foreground">
                {x.duration} · {x.price}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">2. Profissional</p>
        <div className="flex flex-wrap gap-2">
          {DEMO_BOOKING.barbers.map((b, i) => (
            <button key={b} type="button" onClick={() => setBarber(i)} className={cn("rounded-full border px-3 py-1.5 text-sm", i === barber && "border-primary bg-primary text-primary-foreground")}>
              {b}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">3. Horário de amanhã</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {DEMO_BOOKING.times.map((t) => (
            <button key={t} type="button" onClick={() => setTime(t)} className={cn("rounded-[10px] border py-2 text-sm tabular-nums", t === time && "border-primary bg-primary text-primary-foreground")}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <Button disabled={!time} onClick={() => setDone(true)}>
        Confirmar agendamento
      </Button>
    </div>
  );
}

export function Pricing() {
  const [annual, setAnnual] = useState(false);
  return (
    <div className="grid gap-8">
      <div className="mx-auto flex w-fit items-center gap-1 rounded-full border bg-card p-1 text-sm">
        <button type="button" onClick={() => setAnnual(false)} className={cn("rounded-full px-4 py-1.5", !annual && "bg-primary text-primary-foreground")}>
          Mensal
        </button>
        <button type="button" onClick={() => setAnnual(true)} className={cn("rounded-full px-4 py-1.5", annual && "bg-primary text-primary-foreground")}>
          Anual <span className="text-xs opacity-80">(2 meses grátis)</span>
        </button>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {SAAS_PLANS.map((p) => (
          <div key={p.key} className={cn("relative grid gap-4 rounded-[20px] border bg-card p-6 shadow-sm", p.featured && "border-primary shadow-lg md:-translate-y-2")}>
            {p.featured && (
              <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground">Mais escolhido</span>
            )}
            <div>
              <p className="font-display text-2xl">{p.name}</p>
              <p className="text-sm text-muted-foreground">{p.description}</p>
            </div>
            <p>
              <span className="text-4xl font-semibold tracking-tight">{formatCurrency(annual ? Math.round(annualCents(p.monthlyCents) / 12) : p.monthlyCents)}</span>
              <span className="text-sm text-muted-foreground">/mês</span>
              {annual && <span className="block text-xs text-muted-foreground">{formatCurrency(annualCents(p.monthlyCents))} por ano</span>}
            </p>
            <ul className="grid gap-2 text-sm">
              {p.highlights.map((h) => (
                <li key={h} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {h}
                </li>
              ))}
            </ul>
            <Button asChild variant={p.featured ? "default" : "outline"} className="mt-auto">
              <Link href="/cadastro">Testar grátis por 14 dias</Link>
            </Button>
          </div>
        ))}
      </div>
      <p className="text-center text-sm text-muted-foreground">Todos os planos incluem todas as funcionalidades e 14 dias grátis.</p>
    </div>
  );
}
