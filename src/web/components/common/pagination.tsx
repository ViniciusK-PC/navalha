"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useUrlFilters } from "@/web/components/common/filter-bar";
import { Button } from "@/web/components/ui/button";

export function Pagination({ page, pages, total, label = "itens" }: { page: number; pages: number; total: number; label?: string }) {
  const { params, pending } = useUrlFilters();
  if (pages <= 1) return <p className="mt-4 text-sm text-muted-foreground tabular-nums">{total} {label}</p>;

  function href(p: number) {
    const next = new URLSearchParams(params.toString());
    if (p <= 1) next.delete("pagina");
    else next.set("pagina", String(p));
    const qs = next.toString();
    return qs ? `?${qs}` : "?";
  }

  return (
    <nav className="mt-4 flex items-center justify-between gap-2" aria-label="Paginação" aria-busy={pending}>
      <p className="text-sm text-muted-foreground tabular-nums">
        {total} {label} · página {page} de {pages}
      </p>
      <div className="flex gap-2">
        <Button asChild={page > 1} variant="outline" size="sm" disabled={page <= 1}>
          {page > 1 ? (
            <a href={href(page - 1)}>
              <ChevronLeft className="size-4" /> Anterior
            </a>
          ) : (
            <span>
              <ChevronLeft className="size-4" /> Anterior
            </span>
          )}
        </Button>
        <Button asChild={page < pages} variant="outline" size="sm" disabled={page >= pages}>
          {page < pages ? (
            <a href={href(page + 1)}>
              Próxima <ChevronRight className="size-4" />
            </a>
          ) : (
            <span>
              Próxima <ChevronRight className="size-4" />
            </span>
          )}
        </Button>
      </div>
    </nav>
  );
}
