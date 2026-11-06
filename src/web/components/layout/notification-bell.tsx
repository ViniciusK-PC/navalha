"use client";

import { Bell, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/web/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/web/components/ui/popover";
import { formatRelative } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import type { NotificationItem } from "@/api/modules/notifications/actions";
import { api } from "@/web/api/browser";

export function NotificationBell() {
  const router = useRouter();
  const [data, setData] = useState<{ unread: number; items: NotificationItem[] }>({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    void api.notifications.fetchNotifications().then(setData).catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notificações${data.unread ? ` (${data.unread} não lidas)` : ""}`}>
          <Bell className="size-5" />
          {data.unread > 0 && (
            <span className="absolute right-1.5 top-1.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white tabular-nums">
              {data.unread > 9 ? "9+" : data.unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <p className="text-sm font-semibold">Notificações</p>
          {data.unread > 0 && (
            <button
              type="button"
              className="flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
              onClick={async () => {
                await api.notifications.markAllNotificationsRead();
                load();
              }}
            >
              <CheckCheck className="size-3.5" /> Marcar todas como lidas
            </button>
          )}
        </div>
        {data.items.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Nenhuma notificação por enquanto.</p>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {data.items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  className={cn("block w-full px-3 py-2.5 text-left hover:bg-muted", !n.readAt && "bg-primary-soft/50")}
                  onClick={async () => {
                    setOpen(false);
                    if (!n.readAt) await api.notifications.markNotificationRead(n.id);
                    load();
                    if (n.link) router.push(n.link);
                  }}
                >
                  <p className="text-sm font-medium">{n.title}</p>
                  {n.body && <p className="line-clamp-2 text-xs text-muted-foreground">{n.body}</p>}
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{formatRelative(n.createdAt)}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t p-2 text-center">
          <Link href="/app/notificacoes" onClick={() => setOpen(false)} className="text-xs font-medium text-accent-text hover:underline">
            Ver todas
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
