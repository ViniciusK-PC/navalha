"use client";

import { Eye } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/web/components/ui/button";
import { api } from "@/web/api/browser";

/** Faixa fixa enquanto o administrador visualiza o sistema como outra pessoa. */
export function ViewAsBanner({ name, roleLabel }: { name: string; roleLabel: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-info px-4 py-2 text-center text-sm text-white">
      <span className="flex items-center gap-2">
        <Eye className="size-4" aria-hidden /> Você está visualizando como <b>{name}</b> ({roleLabel}) — somente leitura.
      </span>
      <Button size="sm" variant="secondary" className="h-7" disabled={pending} onClick={() => start(async () => void (await api.viewAs.stopViewAs()))}>
        Sair da visualização
      </Button>
    </div>
  );
}
