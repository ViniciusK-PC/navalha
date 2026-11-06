"use client";

import { ChevronRight, Plus, SearchX, UserCog } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/web/components/common/empty-state";
import { useUrlFilters } from "@/web/components/common/filter-bar";
import { PageHeader } from "@/web/components/common/page-header";
import { StatusBadge } from "@/web/components/common/status-badge";
import { initials } from "@/web/components/layout/user-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/web/components/ui/avatar";
import { Button } from "@/web/components/ui/button";
import { Card } from "@/web/components/ui/card";
import { formatPhone } from "@/shared/format";
import { STAFF_COLORS } from "@/shared/organization-defaults";
import type { AccessInfo } from "@/api/modules/team/queries";
import { AccessBadge } from "@/web/features/team/components/access-badge";
import { StaffFormSheet } from "@/web/features/team/components/staff-form-sheet";

export type TeamRow = {
  id: string;
  fullName: string;
  nickname: string | null;
  roleTitle: string | null;
  phone: string | null;
  photoUrl: string | null;
  calendarColor: string;
  isBarber: boolean;
  isActive: boolean;
  acceptsOnlineBooking: boolean;
  commissionServicePercent: number;
  access: AccessInfo;
};

export function TeamView({
  rows,
  total,
  canManage,
  isOwner,
  filters,
}: {
  rows: TeamRow[];
  total: number;
  canManage: boolean;
  isOwner: boolean;
  filters: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { clear } = useUrlFilters();

  return (
    <>
      <PageHeader
        title="Equipe"
        description="Barbeiros e recepção: dados, jornada, folgas, serviços e acesso ao sistema."
        actions={
          canManage && (
            <Button onClick={() => setOpen(true)}>
              <Plus className="size-4" /> Adicionar membro
            </Button>
          )
        }
      />
      {total > 0 && filters}

      {total === 0 ? (
        <EmptyState
          icon={UserCog}
          title="Nenhum profissional cadastrado"
          description="Cadastre os barbeiros para montar a agenda e calcular comissões."
          action={
            canManage && (
              <Button onClick={() => setOpen(true)}>
                <Plus className="size-4" /> Adicionar membro
              </Button>
            )
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Ninguém encontrado"
          description="Tente outra busca ou limpe os filtros."
          action={
            <Button variant="outline" onClick={() => clear(["q", "status", "tipo"])}>
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <Card className="divide-y overflow-hidden p-0">
          {rows.map((r) => (
            <Link
              key={r.id}
              href={`/app/equipe/${r.id}`}
              className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/50 sm:p-4"
            >
              <span className="relative">
                <Avatar className="size-11">
                  {r.photoUrl && <AvatarImage src={r.photoUrl} alt="" />}
                  <AvatarFallback className="text-sm font-semibold text-white" style={{ backgroundColor: r.calendarColor }}>
                    {initials(r.fullName)}
                  </AvatarFallback>
                </Avatar>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{r.nickname ? `${r.fullName} (${r.nickname})` : r.fullName}</span>
                  {!r.isActive && <StatusBadge tone="danger">Inativo</StatusBadge>}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                  {[r.roleTitle ?? (r.isBarber ? "Barbeiro" : "Equipe"), r.phone && formatPhone(r.phone)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="hidden flex-col items-end gap-1 text-right sm:flex">
                <AccessBadge access={r.access} />
                {r.isBarber && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Comissão {r.commissionServicePercent.toLocaleString("pt-BR")}% ·{" "}
                    {r.acceptsOnlineBooking ? "Agenda online" : "Sem agenda online"}
                  </span>
                )}
              </span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          ))}
        </Card>
      )}

      {canManage && (
        <StaffFormSheet
          open={open}
          onOpenChange={setOpen}
          staff={null}
          nextColor={STAFF_COLORS[total % STAFF_COLORS.length]}
          isOwner={isOwner}
        />
      )}
    </>
  );
}
