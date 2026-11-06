"use client";

import { ArrowDown, ArrowUp, Globe, MoreHorizontal, Pencil, Plus, Power, Scissors, SearchX, Trash2 } from "lucide-react";
import Image from "next/image";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { PageHeader } from "@/web/components/common/page-header";
import { EmptyState } from "@/web/components/common/empty-state";
import { useUrlFilters } from "@/web/components/common/filter-bar";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card } from "@/web/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/web/components/ui/dropdown-menu";
import { formatCurrency, formatDuration } from "@/shared/format";
import type { ServiceRow } from "@/api/modules/services/queries";
import { CategoriesDialog } from "@/web/features/services/components/categories-dialog";
import { ServiceFormSheet } from "@/web/features/services/components/service-form-sheet";
import { api } from "@/web/api/browser";

type Barber = { id: string; fullName: string; nickname: string | null; isActive: boolean };
type Group = { id: string | null; name: string; services: ServiceRow[] };

export function ServicesView({
  groups,
  categories,
  barbers,
  canManage,
  totalServices,
  filters,
}: {
  groups: Group[];
  categories: { id: string; name: string; count: number }[];
  barbers: Barber[];
  canManage: boolean;
  totalServices: number;
  filters: React.ReactNode;
}) {
  const [editing, setEditing] = useState<ServiceRow | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toDelete, setToDelete] = useState<ServiceRow | null>(null);
  const [, start] = useTransition();
  const { clear } = useUrlFilters();
  const barberNames = new Map(barbers.map((b) => [b.id, b.nickname || b.fullName.split(" ")[0]]));

  function openNew() {
    setEditing(null);
    setSheetOpen(true);
  }

  function run(promise: Promise<{ ok: boolean; message?: string; error?: string }>) {
    start(async () => {
      const r = await promise;
      if (r.ok) {
        if (r.message) toast.success(r.message);
      } else toast.error(r.error);
    });
  }

  const visible = groups.reduce((n, g) => n + g.services.length, 0);

  return (
    <>
      <PageHeader
        title="Serviços"
        description="O que a barbearia oferece, com duração, preço e quem realiza."
        actions={
          canManage && (
            <>
              <CategoriesDialog categories={categories} />
              <Button onClick={openNew}>
                <Plus className="size-4" /> Novo serviço
              </Button>
            </>
          )
        }
      />
      {totalServices > 0 && filters}

      {totalServices === 0 ? (
        <EmptyState
          icon={Scissors}
          title="Nenhum serviço cadastrado ainda"
          description="Cadastre o que a barbearia oferece, com duração e preço. Os serviços aparecem na agenda e na página de agendamento."
          action={
            canManage && (
              <Button onClick={openNew}>
                <Plus className="size-4" /> Cadastrar serviço
              </Button>
            )
          }
        />
      ) : visible === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Nenhum serviço encontrado"
          description="Tente outra busca ou limpe os filtros."
          action={
            <Button variant="outline" onClick={() => clear(["q", "categoria", "status"])}>
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6">
          {groups
            .filter((g) => g.services.length > 0)
            .map((group) => (
              <section key={group.id ?? "none"}>
                <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{group.name}</h2>
                <Card className="divide-y overflow-hidden p-0">
                  {group.services.map((s, i) => (
                    <div key={s.id} className="flex items-center gap-3 p-3 sm:p-4">
                      <div className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-primary-soft text-accent-text">
                        {s.imageUrl ? (
                          <Image src={s.imageUrl} alt="" fill sizes="48px" className="object-cover" unoptimized />
                        ) : (
                          <Scissors className="size-5" aria-hidden />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{s.name}</p>
                          {!s.isActive && <StatusBadge>Inativo</StatusBadge>}
                          {s.isActive && !s.onlineBooking && <StatusBadge tone="warning">Só agenda interna</StatusBadge>}
                        </div>
                        <p className="mt-0.5 truncate text-sm text-muted-foreground">
                          {s.staff.length === 0
                            ? "Nenhum barbeiro vinculado"
                            : s.staff.map((l) => barberNames.get(l.staffMemberId)).filter(Boolean).join(", ")}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">
                          {s.priceFrom && <span className="text-xs font-normal text-muted-foreground">a partir de </span>}
                          {formatCurrency(s.priceCents)}
                        </p>
                        <p className="text-sm text-muted-foreground tabular-nums">{formatDuration(s.durationMin)}</p>
                      </div>
                      {canManage && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${s.name}`}>
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => {
                                setEditing(s);
                                setSheetOpen(true);
                              }}
                            >
                              <Pencil className="size-4" /> Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => run(api.services.setServiceActive(s.id, !s.isActive))}>
                              <Power className="size-4" /> {s.isActive ? "Desativar" : "Ativar"}
                            </DropdownMenuItem>
                            {i > 0 && (
                              <DropdownMenuItem onSelect={() => run(api.services.moveService(s.id, "up"))}>
                                <ArrowUp className="size-4" /> Mover para cima
                              </DropdownMenuItem>
                            )}
                            {i < group.services.length - 1 && (
                              <DropdownMenuItem onSelect={() => run(api.services.moveService(s.id, "down"))}>
                                <ArrowDown className="size-4" /> Mover para baixo
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(s)}>
                              <Trash2 className="size-4" /> Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  ))}
                </Card>
              </section>
            ))}
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Globe className="size-3.5" /> A ordem desta lista é a ordem da sua página de agendamento.
          </p>
        </div>
      )}

      {canManage && (
        <ServiceFormSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          service={editing}
          categories={categories}
          barbers={barbers}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Excluir “${toDelete?.name}”?`}
        description="Ele deixará de aparecer na agenda e na página de agendamento. Se já tiver sido usado em agendamentos ou comandas, será apenas desativado para preservar o histórico."
        confirmLabel="Excluir serviço"
        destructive
        onConfirm={async () => {
          if (!toDelete) return;
          const r = await api.services.deleteService(toDelete.id);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        }}
      />
    </>
  );
}
