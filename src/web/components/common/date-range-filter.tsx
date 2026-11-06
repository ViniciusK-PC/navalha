"use client";

import { Input } from "@/web/components/ui/input";
import { useUrlFilters } from "@/web/components/common/filter-bar";

const presets = [
  { label: "Hoje", days: 0 },
  { label: "7 dias", days: 6 },
  { label: "30 dias", days: 29 },
] as const;

function iso(offsetDays: number) {
  return new Date(Date.now() - offsetDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Período (?de=…&ate=…) com atalhos. */
export function DateRangeFilter() {
  const { params, set } = useUrlFilters();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="date" className="w-auto bg-card" aria-label="De" value={params.get("de") ?? ""} onChange={(e) => set({ de: e.target.value || null })} />
      <span className="text-sm text-muted-foreground">até</span>
      <Input type="date" className="w-auto bg-card" aria-label="Até" value={params.get("ate") ?? ""} onChange={(e) => set({ ate: e.target.value || null })} />
      {presets.map((p) => (
        <button
          key={p.label}
          type="button"
          onClick={() => set({ de: iso(p.days), ate: iso(0) })}
          className="rounded-full border bg-card px-3 py-1 text-xs hover:bg-muted"
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
