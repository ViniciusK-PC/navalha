"use client";

import { BellRing, MessageCircle, Play, Receipt, UserCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/web/components/ui/button";
import { WhatsAppQueue } from "@/web/features/communication/components/whatsapp-queue";
import type { QueueItem } from "@/api/modules/communication/queries";
import { whatsappLink } from "@/shared/whatsapp";
import { api } from "@/web/api/browser";

/** Ações rápidas de um agendamento de hoje: chegou → iniciar → comanda. */
export function AppointmentQuickActions({
  appointmentId,
  status,
  orderId,
  canOrder,
}: {
  appointmentId: string;
  status: string;
  orderId: string | null;
  canOrder: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function setStatus(next: "arrived" | "in_progress") {
    start(async () => {
      const r = await api.scheduling.updateAppointmentStatus({ appointmentId, status: next });
      if (r.ok) {
        toast.success(next === "arrived" ? "Chegada registrada." : "Atendimento iniciado.");
        router.refresh();
      } else toast.error(r.error);
    });
  }

  return (
    <div className="flex flex-wrap gap-1">
      {(status === "scheduled" || status === "confirmed") && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setStatus("arrived")}>
          <UserCheck className="size-4" /> Chegou
        </Button>
      )}
      {status === "arrived" && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setStatus("in_progress")}>
          <Play className="size-4" /> Iniciar
        </Button>
      )}
      {canOrder && (status === "in_progress" || status === "arrived") && (
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              if (orderId) return router.push(`/app/comandas/${orderId}`);
              const r = await api.orders.openOrder({ appointmentId });
              if (r.ok && r.data) router.push(`/app/comandas/${r.data.id}`);
              else if (!r.ok) toast.error(r.error);
            })
          }
        >
          <Receipt className="size-4" /> Comanda
        </Button>
      )}
    </div>
  );
}

/** Abre o WhatsApp com a mensagem pronta e registra no histórico. */
export function WhatsAppButton({ item, label = "WhatsApp", size = "sm" }: { item: QueueItem; label?: string; size?: "sm" | "icon" }) {
  return (
    <Button
      size={size}
      variant="ghost"
      aria-label={`${label}: ${item.clientName}`}
      onClick={() => {
        window.open(whatsappLink(item.phone, item.text), "_blank", "noopener");
        void api.communication.logMessage({ clientId: item.clientId, templateId: item.templateId, body: item.text, appointmentId: item.appointmentId });
      }}
    >
      <MessageCircle className="size-4" /> {size === "sm" && label}
    </Button>
  );
}

/** Botão "Enviar lembretes" que abre a fila do WhatsApp. */
export function RemindersButton({ items, title = "Lembretes de amanhã" }: { items: QueueItem[]; title?: string }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <BellRing className="size-4" /> Enviar lembretes ({items.length})
      </Button>
      <WhatsAppQueue items={items} title={title} open={open} onOpenChange={setOpen} />
    </>
  );
}
