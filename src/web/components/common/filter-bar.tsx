"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { cn } from "@/web/lib/utils";

/** Lê e grava filtros na URL (?q=…&status=…), preservando os demais parâmetros. */
export function useUrlFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function set(updates: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    next.delete("pagina");
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  function clear(keys: string[]) {
    set(Object.fromEntries(keys.map((k) => [k, null])));
  }

  return { params, set, clear, pending };
}

export type FilterOption = { value: string; label: string };
export type SelectFilter = { key: string; placeholder: string; options: FilterOption[]; allLabel?: string };

export function FilterBar({
  searchPlaceholder = "Buscar…",
  selects = [],
  className,
}: {
  searchPlaceholder?: string;
  selects?: SelectFilter[];
  className?: string;
}) {
  const { params, set, clear, pending } = useUrlFilters();
  const [q, setQ] = useState(params.get("q") ?? "");

  useEffect(() => setQ(params.get("q") ?? ""), [params]);

  useEffect(() => {
    const current = params.get("q") ?? "";
    if (q === current) return;
    const t = setTimeout(() => set({ q: q.trim() || null }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const keys = ["q", ...selects.map((s) => s.key)];
  const active = keys.some((k) => params.get(k));

  return (
    <div className={cn("mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center", className)} aria-busy={pending}>
      <div className="relative sm:w-72">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={searchPlaceholder}
          className="bg-card pl-9"
          aria-label={searchPlaceholder}
        />
      </div>
      {selects.map((s) => (
        <Select key={s.key} value={params.get(s.key) ?? "__all"} onValueChange={(v) => set({ [s.key]: v === "__all" ? null : v })}>
          <SelectTrigger className="bg-card sm:w-48" aria-label={s.placeholder}>
            <SelectValue placeholder={s.placeholder} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">{s.allLabel ?? s.placeholder}</SelectItem>
            {s.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}
      {active && (
        <Button variant="ghost" size="sm" onClick={() => clear(keys)} className="w-fit">
          <X className="size-4" /> Limpar filtros
        </Button>
      )}
    </div>
  );
}
