"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/web/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/web/components/ui/dropdown-menu";
import { cn } from "@/web/lib/utils";
import { CommandPalette } from "@/web/components/layout/command-palette";
import { NotificationBell } from "@/web/components/layout/notification-bell";

export type QuickAction = { label: string; href: string };

export function TopbarActions({
  quickActions,
  cashStatus,
  pages,
  canSearchClients,
  compact,
}: {
  quickActions: QuickAction[];
  cashStatus: "open" | "closed" | null;
  pages: { label: string; href: string }[];
  canSearchClients: boolean;
  compact?: boolean;
}) {
  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <CommandPalette pages={pages} canSearchClients={canSearchClients} />
      {cashStatus && !compact && (
        <Link
          href="/app/caixa"
          className={cn(
            "hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium sm:inline-flex",
            cashStatus === "open" ? "bg-success-soft text-success" : "bg-muted text-muted-foreground",
          )}
        >
          <span className={cn("size-2 rounded-full", cashStatus === "open" ? "bg-success" : "bg-muted-foreground")} />
          {cashStatus === "open" ? "Caixa aberto" : "Caixa fechado"}
        </Link>
      )}
      {quickActions.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size={compact ? "icon" : "default"} aria-label="Novo">
              <Plus className="size-4" />
              {!compact && <span className="hidden sm:inline">Novo</span>}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel>Criar</DropdownMenuLabel>
            {quickActions.map((a) => (
              <DropdownMenuItem key={a.href} asChild>
                <Link href={a.href}>{a.label}</Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <NotificationBell />
    </div>
  );
}
