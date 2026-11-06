"use client";

import { Download, FileUp, MessageCircle, Plus, SearchX, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { EmptyState } from "@/web/components/common/empty-state";
import { useUrlFilters } from "@/web/components/common/filter-bar";
import { PageHeader } from "@/web/components/common/page-header";
import { Pagination } from "@/web/components/common/pagination";
import { initials } from "@/web/components/layout/user-menu";
import { Avatar, AvatarFallback } from "@/web/components/ui/avatar";
import { Button } from "@/web/components/ui/button";
import { Card } from "@/web/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { formatCurrency, formatPhone, formatRelative } from "@/shared/format";
import { whatsappLink } from "@/shared/whatsapp";
import { ClientBadges, isBirthdaySoon } from "@/web/features/clients/components/client-badges";
import { ClientFormSheet } from "@/web/features/clients/components/client-form-sheet";

export type ClientListRow = {
  id: string;
  fullName: string;
  phoneWhatsapp: string | null;
  lastVisitAt: Date | null;
  visitsCount: number;
  totalSpentCents: number;
  birthDate: string | null;
  onlineBookingBlocked: boolean;
  noShowCount: number;
  tags: string[];
  preferredStaffName: string | null;
  isSubscriber: boolean;
  returnDue: boolean;
  missing: boolean;
};

export function ClientsView({
  rows,
  page,
  pages,
  total,
  all,
  barbers,
  canCreate,
  canImport,
  canExport,
  filters,
}: {
  rows: ClientListRow[];
  page: number;
  pages: number;
  total: number;
  all: number;
  barbers: { id: string; fullName: string }[];
  canCreate: boolean;
  canImport: boolean;
  canExport: boolean;
  filters: React.ReactNode;
}) {
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const { clear } = useUrlFilters();

  useEffect(() => {
    if (params.get("novo") === "1" && canCreate) setOpen(true);
  }, [params, canCreate]);

  const ticket = (r: ClientListRow) => (r.visitsCount ? Math.round(r.totalSpentCents / r.visitsCount) : 0);

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Histórico, preferências e relacionamento com cada cliente."
        actions={
          <>
            {canExport && all > 0 && (
              <Button asChild variant="outline">
                <a href={`/app/clientes/exportar?${params.toString()}`}>
                  <Download className="size-4" /> Exportar
                </a>
              </Button>
            )}
            {canImport && (
              <Button asChild variant="outline">
                <Link href="/app/clientes/importar">
                  <FileUp className="size-4" /> Importar planilha
                </Link>
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => setOpen(true)}>
                <Plus className="size-4" /> Novo cliente
              </Button>
            )}
          </>
        }
      />
      {all > 0 && filters}

      {all === 0 ? (
        <EmptyState
          icon={Users}
          title="Nenhum cliente cadastrado ainda"
          description="Cadastre seu primeiro cliente ou importe sua lista de uma planilha."
          action={
            <>
              {canCreate && (
                <Button onClick={() => setOpen(true)}>
                  <Plus className="size-4" /> Cadastrar cliente
                </Button>
              )}
              {canImport && (
                <Button asChild variant="outline">
                  <Link href="/app/clientes/importar">Importar planilha</Link>
                </Button>
              )}
            </>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Nenhum cliente encontrado"
          description="Tente outra busca ou limpe os filtros."
          action={
            <Button variant="outline" onClick={() => clear(["q", "filtro", "barbeiro", "origem", "tag", "ordem"])}>
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <>
          {/* Celular: cartões */}
          <Card className="divide-y overflow-hidden p-0 md:hidden">
            {rows.map((r) => (
              <Link key={r.id} href={`/app/clientes/${r.id}`} className="flex items-center gap-3 p-3 hover:bg-muted/50">
                <Avatar className="size-10">
                  <AvatarFallback className="bg-primary-soft text-sm font-semibold text-accent-text">{initials(r.fullName)}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.fullName}</span>
                  <span className="block text-xs text-muted-foreground">
                    {r.lastVisitAt ? `Última visita ${formatRelative(r.lastVisitAt)}` : "Ainda não veio"} · {r.visitsCount} visitas
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    <ClientBadges
                      isSubscriber={r.isSubscriber}
                      returnDue={r.returnDue}
                      missing={r.missing}
                      blocked={r.onlineBookingBlocked}
                      birthdayThisWeek={isBirthdaySoon(r.birthDate)}
                    />
                  </span>
                </span>
              </Link>
            ))}
          </Card>

          {/* Desktop: tabela */}
          <Card className="hidden overflow-hidden p-0 md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>WhatsApp</TableHead>
                  <TableHead>Última visita</TableHead>
                  <TableHead className="text-right">Visitas</TableHead>
                  <TableHead className="text-right">Ticket médio</TableHead>
                  <TableHead className="text-right">Total gasto</TableHead>
                  <TableHead>Barbeiro preferido</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} className="cursor-pointer">
                    <TableCell>
                      <Link href={`/app/clientes/${r.id}`} className="font-medium hover:underline">
                        {r.fullName}
                      </Link>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <ClientBadges
                          isSubscriber={r.isSubscriber}
                          returnDue={r.returnDue}
                          missing={r.missing}
                          blocked={r.onlineBookingBlocked}
                          birthdayThisWeek={isBirthdaySoon(r.birthDate)}
                        />
                        {r.tags.slice(0, 2).map((t) => (
                          <span key={t} className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                            {t}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {r.phoneWhatsapp ? (
                        <a
                          href={whatsappLink(r.phoneWhatsapp)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:text-accent-text"
                        >
                          <MessageCircle className="size-3.5" /> {formatPhone(r.phoneWhatsapp)}
                        </a>
                      ) : (
                        <span className="text-muted-foreground">Oculto</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.lastVisitAt ? formatRelative(r.lastVisitAt) : "Ainda não veio"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.visitsCount}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCurrency(ticket(r))}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCurrency(r.totalSpentCents)}</TableCell>
                    <TableCell className="text-muted-foreground">{r.preferredStaffName ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <Pagination page={page} pages={pages} total={total} label={total === 1 ? "cliente" : "clientes"} />
        </>
      )}

      {canCreate && <ClientFormSheet open={open} onOpenChange={setOpen} client={null} barbers={barbers} />}
    </>
  );
}
