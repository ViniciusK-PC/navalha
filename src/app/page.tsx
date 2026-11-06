import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Camera,
  Check,
  Columns3,
  Crown,
  ListOrdered,
  MessageCircle,
  Package,
  Percent,
  Receipt,
  Scissors,
  Stamp,
  Star,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/web/components/common/logo";
import { Button } from "@/web/components/ui/button";
import { getSessionUser } from "@/web/lib/session";
import { AUDIENCES, FAQ, FEATURES, PROBLEMS, STEPS, TESTIMONIALS } from "@/web/features/marketing/marketing";
import { BookingDemo, LandingHeader, Pricing } from "@/web/features/marketing/components/landing-interactive";

export const metadata: Metadata = {
  title: "Navalha — Sistema para barbearias: agenda online, comanda, caixa e comissões",
  description:
    "Agendamento online 24 horas, lembretes no WhatsApp, comanda, caixa, comissões automáticas e clube de assinatura. Teste grátis por 14 dias, sem cartão.",
  openGraph: {
    title: "Navalha — Agenda cheia, cadeira girando e caixa no controle.",
    description: "O sistema completo para barbearias. Teste grátis por 14 dias.",
    locale: "pt_BR",
    type: "website",
  },
};

const ICONS: Record<string, LucideIcon> = {
  calendar: CalendarDays,
  columns: Columns3,
  message: MessageCircle,
  queue: ListOrdered,
  receipt: Receipt,
  percent: Percent,
  crown: Crown,
  stamp: Stamp,
  package: Package,
  camera: Camera,
  chart: BarChart3,
};

function Section({ id, eyebrow, title, children, className }: { id?: string; eyebrow?: string; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`scroll-mt-20 px-4 py-16 sm:py-24 ${className ?? ""}`}>
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          {eyebrow && <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-accent-text">{eyebrow}</p>}
          <h2 className="font-display text-3xl leading-tight sm:text-4xl">{title}</h2>
        </div>
        {children}
      </div>
    </section>
  );
}

/** Composição do herói: celular com a escolha de horário, agenda por barbeiro e extrato de comissão. */
function HeroVisual() {
  const cols = [
    { name: "Diego", color: "#D4A64A", items: [["09:00", "Carlos S.", "Corte + Barba", 2], ["10:20", "Rafael O.", "Degradê", 1], ["11:00", "Lucas A.", "Corte", 1]] },
    { name: "Matheus", color: "#0F766E", items: [["09:00", "Bruno C.", "Barba", 1], ["09:40", "Thiago R.", "Corte", 1], ["11:00", "Felipe M.", "Platinado", 2]] },
  ] as const;
  return (
    <div className="relative mx-auto h-[440px] w-full max-w-[560px]" aria-hidden>
      <div className="absolute left-0 top-6 w-[62%] rounded-[18px] border bg-card p-3 shadow-xl">
        <p className="mb-2 flex items-center justify-between text-xs font-medium">
          Agenda · hoje <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] text-success">Caixa aberto</span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          {cols.map((c) => (
            <div key={c.name} className="grid content-start gap-1.5">
              <p className="text-[11px] font-semibold">{c.name}</p>
              {c.items.map(([t, n, s, h]) => (
                <div key={t + n} className="rounded-[8px] border-l-4 bg-muted/70 p-1.5 text-[10px] leading-tight" style={{ borderColor: c.color, minHeight: 34 * Number(h) }}>
                  <b className="tabular-nums">{t}</b> {n}
                  <span className="block text-muted-foreground">{s}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="absolute right-0 top-0 w-[44%] rounded-[30px] border-[6px] border-zinc-900 bg-card p-3 shadow-2xl">
        <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-zinc-300" />
        <p className="text-center font-display text-base">Barbearia Exemplo</p>
        <p className="mb-2 text-center text-[10px] text-muted-foreground">Corte + Barba · com Diego</p>
        <div className="grid grid-cols-3 gap-1.5">
          {["09:00", "09:40", "10:20", "14:00", "14:40", "17:00"].map((t, i) => (
            <span key={t} className={`rounded-[8px] border py-1 text-center text-[10px] tabular-nums ${i === 3 ? "border-primary bg-primary text-primary-foreground" : ""}`}>
              {t}
            </span>
          ))}
        </div>
        <span className="mt-2 block rounded-[10px] bg-primary py-1.5 text-center text-[11px] font-medium text-primary-foreground">Confirmar</span>
      </div>
      <div className="absolute bottom-0 right-6 w-[58%] rounded-[18px] border bg-card p-4 shadow-xl">
        <p className="text-xs font-semibold">Extrato de comissão · Diego</p>
        <div className="mt-2 grid gap-1 text-[11px]">
          {[
            ["Serviços (86)", "R$ 2.180,00"],
            ["Produtos (14)", "R$ 61,50"],
            ["Vale 10/11", "− R$ 200,00"],
          ].map(([l, v]) => (
            <p key={l} className="flex justify-between">
              <span className="text-muted-foreground">{l}</span>
              <span className="tabular-nums">{v}</span>
            </p>
          ))}
          <p className="mt-1 flex justify-between border-t pt-1 text-xs font-semibold">
            <span>A receber</span>
            <span className="tabular-nums text-success">R$ 2.041,50</span>
          </p>
        </div>
      </div>
    </div>
  );
}

export default async function LandingPage() {
  const loggedIn = !!(await getSessionUser());
  return (
    <div className="min-h-dvh bg-background">
      <LandingHeader loggedIn={loggedIn} />
      <main>
        {/* Herói */}
        <section className="overflow-hidden px-4 pb-16 pt-12 sm:pt-20">
          <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
            <div className="grid gap-6">
              <h1 className="font-display text-4xl leading-[1.05] sm:text-6xl">Agenda cheia, cadeira girando e caixa no controle.</h1>
              <p className="text-lg text-muted-foreground">
                O sistema completo para barbearias: agendamento online 24 horas, lembretes no WhatsApp, comanda, caixa, comissões automáticas e clube de assinatura. Pare de
                responder agendamento com a máquina na mão.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg">
                  <Link href="/cadastro">
                    Testar grátis por 14 dias <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <a href="#como-funciona">Ver como funciona</a>
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">Sem cartão de crédito. Sua página de agendamento no ar em 10 minutos.</p>
            </div>
            <HeroVisual />
          </div>
        </section>

        {/* Problemas */}
        <Section title="Se a sua barbearia funciona no WhatsApp e no caderno, você já viveu isso:" className="bg-muted/40">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PROBLEMS.map((p) => (
              <div key={p.title} className="rounded-[16px] border bg-card p-5">
                <TriangleAlert className="mb-3 size-5 text-warning" />
                <p className="font-semibold leading-snug">{p.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* Funcionalidades */}
        <Section id="funcionalidades" eyebrow="Funcionalidades" title="Tudo o que a sua barbearia precisa, em um só lugar">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = ICONS[f.icon] ?? Scissors;
              return (
                <div key={f.title} className="rounded-[16px] border bg-card p-5">
                  <span className="mb-3 flex size-10 items-center justify-center rounded-full bg-primary-soft text-accent-text">
                    <Icon className="size-5" />
                  </span>
                  <p className="font-semibold">{f.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
                </div>
              );
            })}
          </div>
        </Section>

        {/* Destaque 1 */}
        <section className="bg-sidebar px-4 py-16 text-white sm:py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
            <div className="grid gap-4">
              <h2 className="font-display text-3xl leading-tight sm:text-4xl">Sua barbearia aberta para agendamentos 24 horas por dia</h2>
              <p className="text-white/75">
                Você ganha um link próprio para colocar na bio do Instagram e mandar no WhatsApp. O cliente escolhe o serviço, o barbeiro e o horário — e recebe a confirmação na
                hora. Enquanto isso, você corta cabelo.
              </p>
              <ul className="grid gap-2 text-white/85">
                {["Só aparecem horários realmente livres", "Confirmar, remarcar e cancelar pelo link", "Lista de espera quando o dia lota"].map((t) => (
                  <li key={t} className="flex gap-2">
                    <Check className="mt-0.5 size-5 text-primary" /> {t}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-white/50">Experimente ao lado: é uma demonstração com dados de exemplo.</p>
            </div>
            <div className="rounded-[24px] bg-background p-5 text-foreground shadow-2xl">
              <BookingDemo />
            </div>
          </div>
        </section>

        {/* Destaque 2 */}
        <Section title="Qualquer barbeiro sabe exatamente como o cliente gosta">
          <div className="mx-auto grid max-w-4xl items-center gap-10 md:grid-cols-2">
            <div className="rounded-[20px] border bg-card p-5 shadow-lg">
              <div className="flex items-center gap-3">
                <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft font-semibold text-accent-text">CS</span>
                <div>
                  <p className="font-semibold">Carlos Souza</p>
                  <p className="text-xs text-muted-foreground">12 visitas · volta a cada 18 dias · Assinante</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 rounded-[12px] bg-muted p-3 text-sm">
                <p>
                  <span className="text-muted-foreground">Laterais:</span> máquina 1
                </p>
                <p>
                  <span className="text-muted-foreground">Degradê:</span> baixo
                </p>
                <p>
                  <span className="text-muted-foreground">Em cima:</span> tesoura
                </p>
                <p>
                  <span className="text-muted-foreground">Produto:</span> pomada matte
                </p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {["Antes", "Depois"].map((l, i) => (
                  <div key={l} className={`flex aspect-[4/3] items-end rounded-[12px] p-2 text-xs font-medium text-white ${i ? "bg-gradient-to-br from-zinc-600 to-zinc-900" : "bg-gradient-to-br from-zinc-400 to-zinc-700"}`}>
                    {l}
                  </div>
                ))}
              </div>
            </div>
            <div className="grid gap-3 text-muted-foreground">
              <p>
                A ficha do cliente guarda a máquina, o degradê, o produto preferido, as sensibilidades e as fotos de antes e depois de cada corte. O barbeiro vê tudo antes de o cliente
                sentar na cadeira.
              </p>
              <p>Cliente atendido do jeito que gosta, qualquer que seja o barbeiro, volta sempre.</p>
            </div>
          </div>
        </Section>

        {/* Destaque 3 */}
        <Section title="Comissão sem discussão no fim do mês" className="bg-muted/40">
          <div className="mx-auto grid max-w-4xl items-center gap-10 md:grid-cols-2">
            <div className="grid gap-3 text-muted-foreground md:order-2">
              <p>
                Cada comanda fechada já calcula a comissão de serviços e produtos, com a regra de cada barbeiro. Os vales entram como desconto e o extrato mostra tudo, linha por
                linha.
              </p>
              <p>No dia do pagamento, um clique: o sistema registra o pagamento e lança a despesa no financeiro.</p>
            </div>
            <div className="rounded-[20px] border bg-card p-5 shadow-lg">
              <p className="font-semibold">Extrato · Matheus Lima · 1 a 15/11</p>
              <div className="mt-3 grid gap-1.5 text-sm">
                {[
                  ["Serviços · 64 atendimentos (45%)", "R$ 1.620,00"],
                  ["Produtos · 9 vendas (10%)", "R$ 38,70"],
                  ["Clube · 18 atendimentos", "R$ 270,00"],
                  ["Gorjetas", "R$ 45,00"],
                  ["Vale de 05/11", "− R$ 150,00"],
                ].map(([l, v]) => (
                  <p key={l} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{l}</span>
                    <span className="tabular-nums">{v}</span>
                  </p>
                ))}
                <p className="mt-1 flex justify-between border-t pt-2 font-semibold">
                  <span>Líquido a pagar</span>
                  <span className="tabular-nums text-success">R$ 1.823,70</span>
                </p>
              </div>
            </div>
          </div>
        </Section>

        {/* Como funciona */}
        <Section id="como-funciona" eyebrow="Como funciona" title="Comece hoje, em três passos">
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-[16px] border bg-card p-6">
                <span className="mb-3 flex size-10 items-center justify-center rounded-full bg-primary font-display text-xl text-primary-foreground">{i + 1}</span>
                <p className="font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* Para quem é */}
        <Section title="Para quem é o Navalha" className="bg-muted/40">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {AUDIENCES.map((a) => (
              <div key={a.title} className="rounded-[16px] border bg-card p-5">
                <Scissors className="mb-3 size-5 text-accent-text" />
                <p className="font-semibold">{a.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{a.text}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* Preços */}
        <Section id="precos" eyebrow="Preços" title="Um preço justo para cada tamanho de barbearia">
          <Pricing />
        </Section>

        {TESTIMONIALS.length > 0 && (
          <Section title="Quem usa, recomenda" className="bg-muted/40">
            <div className="grid gap-4 md:grid-cols-3">
              {TESTIMONIALS.map((t) => (
                <figure key={t.name} className="rounded-[16px] border bg-card p-5">
                  <div className="mb-2 flex text-primary">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="size-4 fill-current" />
                    ))}
                  </div>
                  <blockquote className="text-sm">“{t.text}”</blockquote>
                  <figcaption className="mt-3 text-sm font-medium">
                    {t.name} <span className="font-normal text-muted-foreground">· {t.shop}, {t.city}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </Section>
        )}

        {/* Dúvidas */}
        <Section id="duvidas" eyebrow="Dúvidas" title="Perguntas frequentes">
          <div className="mx-auto grid max-w-3xl gap-2">
            {FAQ.map((f) => (
              <details key={f.q} className="group rounded-[14px] border bg-card px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {f.q}
                  <span className="text-xl text-muted-foreground transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* CTA final */}
        <section className="bg-sidebar px-4 py-16 text-center text-white sm:py-20">
          <div className="mx-auto grid max-w-2xl justify-items-center gap-5">
            <h2 className="font-display text-3xl sm:text-4xl">Sua barbearia organizada a partir de hoje.</h2>
            <p className="text-white/75">Teste todas as funcionalidades por 14 dias. Sem cartão de crédito, sem compromisso.</p>
            <Button asChild size="lg">
              <Link href="/cadastro">
                Testar grátis por 14 dias <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t px-4 py-10">
        <div className="mx-auto grid max-w-6xl gap-6 text-sm sm:grid-cols-[1fr_auto_auto] sm:items-start">
          <div className="grid gap-2">
            <Logo />
            <p className="text-muted-foreground">O sistema completo para barbearias.</p>
          </div>
          <nav className="grid gap-2" aria-label="Produto">
            <a href="#funcionalidades" className="text-muted-foreground hover:text-foreground">
              Funcionalidades
            </a>
            <a href="#precos" className="text-muted-foreground hover:text-foreground">
              Preços
            </a>
            <Link href="/entrar" className="text-muted-foreground hover:text-foreground">
              Entrar
            </Link>
          </nav>
          <nav className="grid gap-2" aria-label="Institucional">
            <Link href="/termos" className="text-muted-foreground hover:text-foreground">
              Termos de uso
            </Link>
            <Link href="/privacidade" className="text-muted-foreground hover:text-foreground">
              Política de privacidade
            </Link>
            <a href="mailto:contato@navalha.app" className="text-muted-foreground hover:text-foreground">
              contato@navalha.app
            </a>
          </nav>
        </div>
        <p className="mx-auto mt-8 max-w-6xl text-xs text-muted-foreground">© {new Date().getFullYear()} Navalha. Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}
