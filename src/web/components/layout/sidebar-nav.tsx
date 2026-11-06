"use client";

import {
  Bell,
  BarChart3,
  CalendarDays,
  Crown,
  Landmark,
  MessageCircle,
  Percent,
  Settings,
  Stamp,
  Star,
  LayoutDashboard,
  ListOrdered,
  Package,
  Receipt,
  Scissors,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavGroup, NavIcon } from "@/web/lib/navigation";
import { cn } from "@/web/lib/utils";

const icons: Record<NavIcon, LucideIcon> = {
  home: LayoutDashboard,
  scissors: Scissors,
  team: UserCog,
  calendar: CalendarDays,
  queue: ListOrdered,
  receipt: Receipt,
  wallet: Wallet,
  users: Users,
  package: Package,
  bell: Bell,
  crown: Crown,
  stamp: Stamp,
  star: Star,
  percent: Percent,
  finance: Landmark,
  message: MessageCircle,
  chart: BarChart3,
  settings: Settings,
};

export function SidebarNav({
  groups,
  collapsed = false,
  onNavigate,
}: {
  groups: NavGroup[];
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Menu principal" className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.label}>
          {!collapsed && (
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
              {group.label}
            </p>
          )}
          <ul className="grid gap-0.5">
            {group.items.map((item) => {
              const active = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
              const Icon = icons[item.icon];
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors",
                      "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-white",
                      active && "bg-sidebar-accent text-white",
                      collapsed && "justify-center px-0",
                    )}
                  >
                    {active && (
                      <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-sidebar-primary" />
                    )}
                    <Icon
                      className={cn("size-[19px] shrink-0", active ? "text-sidebar-primary" : "text-sidebar-muted")}
                      strokeWidth={1.75}
                      aria-hidden
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
