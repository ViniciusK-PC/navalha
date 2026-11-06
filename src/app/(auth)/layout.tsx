import { CalendarCheck, Percent, Scissors } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/web/components/common/logo";

const benefits = [
  { icon: CalendarCheck, text: "Agendamento online 24 horas, com lembretes no WhatsApp." },
  { icon: Scissors, text: "Ficha de cada cliente com preferências e fotos do corte." },
  { icon: Percent, text: "Comissões e vales calculados automaticamente." },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-4 py-6 sm:px-8">
        <Link href="/entrar" className="w-fit" aria-label="Navalha — início">
          <Logo />
        </Link>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</main>
      </div>
      <aside className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-primary/10 blur-3xl"
        />
        <Logo inverted />
        <div className="relative max-w-md">
          <p className="font-display text-4xl leading-tight text-white">
            Agenda cheia, cadeira girando e caixa no controle.
          </p>
          <ul className="mt-8 space-y-4">
            {benefits.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sidebar-foreground">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-sidebar-accent text-sidebar-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="text-[15px] leading-relaxed">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-sidebar-muted">© {new Date().getFullYear()} Navalha</p>
      </aside>
    </div>
  );
}
