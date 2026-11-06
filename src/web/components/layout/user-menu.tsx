"use client";

import { Eye, LogOut, Monitor, Moon, Sun, UserRound } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useTransition } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/web/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/web/components/ui/dropdown-menu";
import { cn } from "@/web/lib/utils";
import { api } from "@/web/api/browser";

export type ShellUser = {
  name: string;
  email: string;
  avatarUrl: string | null;
  roleLabel: string;
  /** Administração: profissionais disponíveis para "Visualizar como". */
  viewAsBarbers?: { id: string; name: string }[] | null;
};

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function UserMenu({
  user,
  compact,
  variant,
}: {
  user: ShellUser;
  compact?: boolean;
  variant: "sidebar" | "topbar";
}) {
  const { theme, setTheme } = useTheme();
  const [, startTransition] = useTransition();

  function changeTheme(value: string) {
    setTheme(value);
    startTransition(() => {
      void api.profile.updateTheme(value as "light" | "dark" | "system");
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex items-center gap-3 rounded-[10px] text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
          variant === "sidebar" && "w-full p-2 hover:bg-sidebar-accent",
          variant === "sidebar" && compact && "w-auto justify-center",
        )}
        aria-label="Menu do usuário"
      >
        <Avatar className="size-9">
          {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
          <AvatarFallback className="bg-primary-soft text-sm font-semibold text-accent-text">
            {initials(user.name)}
          </AvatarFallback>
        </Avatar>
        {!compact && (
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-white">{user.name}</span>
            <span className="block truncate text-xs text-sidebar-muted">{user.roleLabel}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side={variant === "sidebar" ? "top" : "bottom"} className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/app/configuracoes/perfil">
            <UserRound className="size-4" /> Meu perfil
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Sun className="size-4" /> Tema
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={changeTheme}>
              <DropdownMenuRadioItem value="light">
                <Sun className="size-4" /> Claro
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">
                <Moon className="size-4" /> Escuro
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">
                <Monitor className="size-4" /> Sistema
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {user.viewAsBarbers && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Eye className="size-4" /> Visualizar como
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-80 overflow-y-auto">
              <DropdownMenuItem onSelect={() => startTransition(() => void api.viewAs.startViewAs({ role: "receptionist" }))}>Recepção</DropdownMenuItem>
              {user.viewAsBarbers.map((b) => (
                <DropdownMenuItem key={b.id} onSelect={() => startTransition(() => void api.viewAs.startViewAs({ role: "barber", staffId: b.id }))}>
                  {b.name} (Barbeiro)
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Portal de um cliente: abra a ficha do cliente › ⋯ › Ver portal do cliente</DropdownMenuLabel>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => startTransition(async () => void (await api.auth.signOut()))}>
          <LogOut className="size-4" /> Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
