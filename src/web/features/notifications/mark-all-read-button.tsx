"use client";

import { CheckCheck } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/web/components/ui/button";
import { api } from "@/web/api/browser";

export function MarkAllReadButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await api.notifications.markAllNotificationsRead();
          toast.success("Notificações marcadas como lidas.");
        })
      }
    >
      <CheckCheck className="size-4" /> Marcar todas como lidas
    </Button>
  );
}
