"use client";

import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/web/components/common/logo";
import { Button } from "@/web/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/web/components/ui/sheet";
import type { NavGroup } from "@/web/lib/navigation";
import { cn } from "@/web/lib/utils";
import { SidebarNav } from "@/web/components/layout/sidebar-nav";
import { TopbarActions, type QuickAction } from "@/web/components/layout/topbar-actions";
import { UserMenu, type ShellUser } from "@/web/components/layout/user-menu";

const COLLAPSE_KEY = "navalha:sidebar-collapsed";

export function AppShell({
  groups,
  user,
  organizationName,
  planBadge,
  quickActions,
  cashStatus,
  canSearchClients,
  children,
}: {
  groups: NavGroup[];
  user: ShellUser;
  organizationName: string;
  planBadge: string | null;
  quickActions: QuickAction[];
  cashStatus: "open" | "closed" | null;
  canSearchClients: boolean;
  children: React.ReactNode;
}) {
  const pages = groups.flatMap((g) => g.items.map((i) => ({ label: i.label, href: i.href })));
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      // armazenamento indisponível: mantém expandido
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });
  }

  const sidebarFooter = (isCollapsed: boolean) => (
    <div className={cn("border-t border-sidebar-border pt-3", isCollapsed && "flex justify-center")}>
      {!isCollapsed && (
        <div className="mb-3 px-3">
          <p className="truncate text-sm font-semibold text-white">{organizationName}</p>
          {planBadge && <p className="mt-0.5 text-xs text-sidebar-primary">{planBadge}</p>}
        </div>
      )}
      <UserMenu user={user} compact={isCollapsed} variant="sidebar" />
    </div>
  );

  return (
    <div className="min-h-dvh lg:flex">
      {/* Menu lateral (desktop) */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col bg-sidebar px-3 py-4 transition-[width] duration-200 lg:flex print:hidden",
          collapsed ? "w-[72px]" : "w-[260px]",
        )}
      >
        <div className={cn("mb-6 flex items-center", collapsed ? "justify-center" : "justify-between px-2")}>
          <Link href="/app" aria-label="Início">
            {collapsed ? <Logo className="[&>span:last-child]:hidden" inverted /> : <Logo inverted />}
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto">
          <SidebarNav groups={groups} collapsed={collapsed} />
        </div>
        <button
          type="button"
          onClick={toggleCollapsed}
          className="mb-3 flex h-9 items-center gap-2 rounded-[10px] px-3 text-xs text-sidebar-muted hover:bg-sidebar-accent hover:text-white"
          aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
        >
          {collapsed ? <PanelLeftOpen className="mx-auto size-4" /> : <PanelLeftClose className="size-4" />}
          {!collapsed && "Recolher menu"}
        </button>
        {sidebarFooter(collapsed)}
      </aside>

      {/* Menu lateral (celular) */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-[280px] border-none bg-sidebar p-0 text-sidebar-foreground">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Navegação do sistema</SheetDescription>
          <div className="flex h-full flex-col px-3 py-4">
            <div className="mb-6 px-2">
              <Logo inverted />
            </div>
            <div className="flex-1 overflow-y-auto">
              <SidebarNav groups={groups} onNavigate={() => setMobileOpen(false)} />
            </div>
            {sidebarFooter(false)}
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur lg:hidden print:hidden">
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="Abrir menu">
            <Menu className="size-5" />
          </Button>
          <Logo className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
          <div className="ml-auto flex items-center gap-1">
            <TopbarActions quickActions={quickActions} cashStatus={cashStatus} pages={pages} canSearchClients={canSearchClients} compact />
            <UserMenu user={user} compact variant="topbar" />
          </div>
        </header>
        <div className="sticky top-0 z-30 hidden h-14 items-center justify-end gap-3 border-b bg-background/85 px-8 backdrop-blur lg:flex print:hidden">
          <TopbarActions quickActions={quickActions} cashStatus={cashStatus} pages={pages} canSearchClients={canSearchClients} />
        </div>
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
