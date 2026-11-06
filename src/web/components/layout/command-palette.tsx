"use client";

import { Search, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/web/components/ui/command";
import { Button } from "@/web/components/ui/button";
import { formatPhone } from "@/shared/format";
import { api } from "@/web/api/browser";

type Page = { label: string; href: string };

/** Busca global (Ctrl/⌘ + K): páginas do sistema e clientes. */
export function CommandPalette({ pages, canSearchClients }: { pages: Page[]; canSearchClients: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [clients, setClients] = useState<{ id: string; fullName: string; phoneWhatsapp: string | null }[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!canSearchClients || term.trim().length < 2) {
      setClients([]);
      return;
    }
    const t = setTimeout(() => void api.clients.searchClients(term).then(setClients), 200);
    return () => clearTimeout(t);
  }, [term, canSearchClients]);

  function go(href: string) {
    setOpen(false);
    setTerm("");
    router.push(href);
  }

  return (
    <>
      <Button
        variant="outline"
        className="hidden h-9 w-64 justify-start gap-2 bg-card font-normal text-muted-foreground lg:flex"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" /> Buscar…
        <kbd className="ml-auto rounded border bg-muted px-1.5 text-[10px]">Ctrl K</kbd>
      </Button>
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Buscar" onClick={() => setOpen(true)}>
        <Search className="size-5" />
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Buscar" description="Busque páginas e clientes">
        <CommandInput placeholder="Buscar clientes ou páginas…" value={term} onValueChange={setTerm} />
        <CommandList>
          <CommandEmpty>Nada encontrado.</CommandEmpty>
          {clients.length > 0 && (
            <CommandGroup heading="Clientes">
              {clients.map((c) => (
                <CommandItem key={c.id} value={`cliente ${c.fullName} ${c.phoneWhatsapp ?? ""}`} onSelect={() => go(`/app/clientes/${c.id}`)}>
                  <User className="size-4" /> {c.fullName}
                  {c.phoneWhatsapp && <span className="ml-auto text-xs text-muted-foreground">{formatPhone(c.phoneWhatsapp)}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Páginas">
            {pages.map((p) => (
              <CommandItem key={p.href} value={`pagina ${p.label}`} onSelect={() => go(p.href)}>
                {p.label}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
