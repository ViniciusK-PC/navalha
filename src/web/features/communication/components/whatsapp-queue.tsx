"use client";

import { MessageCircle, SkipForward } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/web/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Progress } from "@/web/components/ui/progress";
import { formatPhone } from "@/shared/format";
import { whatsappLink } from "@/shared/whatsapp";
import type { QueueItem } from "@/api/modules/communication/queries";
import { api } from "@/web/api/browser";

/** Fila de mensagens: abre o WhatsApp de cada cliente, um por vez, com o texto pronto. */
export function WhatsAppQueue({ items, open, onOpenChange, title }: { items: QueueItem[]; open: boolean; onOpenChange: (o: boolean) => void; title: string }) {
  const [index, setIndex] = useState(0);
  const [sent, setSent] = useState(0);
  const item = items[index];
  const done = index >= items.length;

  function close() {
    if (sent) toast.success(`${sent} mensagem(ns) aberta(s) no WhatsApp.`);
    setIndex(0);
    setSent(0);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {done ? "Fila concluída." : `Mensagem ${index + 1} de ${items.length}`}
          </DialogDescription>
        </DialogHeader>
        <Progress value={(Math.min(index, items.length) / Math.max(1, items.length)) * 100} className="h-1.5" />
        {done ? (
          <p className="py-6 text-center text-sm">Pronto! Você passou por todos os {items.length} contatos.</p>
        ) : (
          <div className="grid gap-2">
            <p className="font-medium">
              {item.clientName} <span className="text-sm font-normal text-muted-foreground">· {formatPhone(item.phone)}</span>
            </p>
            {item.detail && <p className="text-xs text-muted-foreground">{item.detail}</p>}
            <p className="whitespace-pre-wrap rounded-[10px] bg-muted p-3 text-sm">{item.text}</p>
          </div>
        )}
        <DialogFooter className="gap-2">
          {done ? (
            <Button onClick={close}>Concluir</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setIndex((i) => i + 1)}>
                <SkipForward className="size-4" /> Pular
              </Button>
              <Button
                onClick={() => {
                  window.open(whatsappLink(item.phone, item.text), "_blank", "noopener");
                  void api.communication.logMessage({ clientId: item.clientId, templateId: item.templateId, body: item.text, appointmentId: item.appointmentId });
                  setSent((s) => s + 1);
                  setIndex((i) => i + 1);
                }}
              >
                <MessageCircle className="size-4" /> Abrir WhatsApp e ir para a próxima
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
