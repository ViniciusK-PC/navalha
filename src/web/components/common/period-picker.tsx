"use client";

import { Input } from "@/web/components/ui/input";
import { presetLabels, presetRange, type PresetKey } from "@/shared/periods";
import { cn } from "@/web/lib/utils";
import { useUrlFilters } from "@/web/components/common/filter-bar";

/** Seletor de período com atalhos (grava ?de=&ate= na URL). */
export function PeriodPicker({ from, to, presets }: { from: string; to: string; presets: PresetKey[] }) {
  const { set, pending } = useUrlFilters();
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" aria-busy={pending}>
      {presets.map((p) => {
        const r = presetRange(p);
        const active = r.from === from && r.to === to;
        return (
          <button
            key={p}
            type="button"
            onClick={() => set({ de: r.from, ate: r.to })}
            className={cn("rounded-full border bg-card px-3 py-1 text-sm hover:bg-muted", active && "border-primary bg-primary-soft font-medium")}
          >
            {presetLabels[p]}
          </button>
        );
      })}
      <div className="flex items-center gap-2">
        <Input type="date" className="h-9 w-auto bg-card" value={from} onChange={(e) => e.target.value && set({ de: e.target.value, ate: to })} aria-label="De" />
        <span className="text-sm text-muted-foreground">até</span>
        <Input type="date" className="h-9 w-auto bg-card" value={to} onChange={(e) => e.target.value && set({ de: from, ate: e.target.value })} aria-label="Até" />
      </div>
    </div>
  );
}
