"use client";

import { CalendarPlus, Crown, History, Home, LogOut, Stamp, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/web/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { cn } from "@/web/lib/utils";
import { api } from "@/web/api/browser";

const ITEMS = [
  { href: "/cliente", label: "Início", icon: Home, mobile: true },
  { href: "/cliente/agendar", label: "Agendar", icon: CalendarPlus, mobile: true },
  { href: "/cliente/historico", label: "Histórico", icon: History, mobile: true },
  { href: "/cliente/assinatura", label: "Assinatura", icon: Crown, mobile: false },
  { href: "/cliente/fidelidade", label: "Fidelidade", icon: Stamp, mobile: false },
  { href: "/cliente/perfil", label: "Perfil", icon: UserRound, mobile: true },
];

const isActive = (pathname: string, href: string) => (href === "/cliente" ? pathname === href : pathname.startsWith(href));

export function PortalTopNav({ organizations, currentId }: { organizations: { id: string; name: string }[]; currentId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Portal" className="hidden gap-1 md:flex">
        {ITEMS.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            className={cn("rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted", isActive(pathname, i.href) && "bg-primary text-primary-foreground hover:bg-primary")}
          >
            {i.label}
          </Link>
        ))}
      </nav>
      {organizations.length > 1 && (
        <Select
          value={currentId}
          disabled={pending}
          onValueChange={(id) =>
            start(async () => {
              await api.portal.switchPortalOrganization(id);
              router.refresh();
            })
          }
        >
          <SelectTrigger className="h-8 w-44" aria-label="Trocar de barbearia">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {organizations.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Button size="icon" variant="ghost" aria-label="Sair" onClick={() => start(async () => void (await api.auth.signOut()))}>
        <LogOut className="size-4" />
      </Button>
    </div>
  );
}

/** Navegação inferior no celular (Início, Agendar, Histórico, Perfil). */
export function PortalBottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Portal" className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="grid grid-cols-4">
        {ITEMS.filter((i) => i.mobile).map((i) => {
          const active = isActive(pathname, i.href);
          return (
            <li key={i.href}>
              <Link href={i.href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground", active && "font-medium text-foreground")}>
                <i.icon className={cn("size-5", active && "text-primary")} aria-hidden />
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
