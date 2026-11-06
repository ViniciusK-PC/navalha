"use client";

import { Copy, Download, ExternalLink, Link2 } from "lucide-react";
import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";

/** Link da página de agendamento com botão de copiar e QR Code para imprimir. */
export function BookingLinkCard({ slug, compact = false }: { slug: string; compact?: boolean }) {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    const u = `${window.location.origin}/b/${slug}`;
    setUrl(u);
    void QRCode.toDataURL(u, { margin: 1, width: 480 }).then(setQr);
  }, [slug]);

  return (
    <Card>
      <CardContent className={compact ? "grid gap-3 p-4" : "grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center"}>
        <div className="grid gap-2">
          <p className="flex items-center gap-2 font-medium">
            <Link2 className="size-4 text-accent-text" /> Sua página de agendamento
          </p>
          <p className="text-sm text-muted-foreground">Coloque na bio do Instagram e mande no WhatsApp: o cliente agenda sozinho, 24 horas por dia.</p>
          <div className="flex gap-2">
            <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link de agendamento" />
            <Button
              variant="outline"
              size="icon"
              aria-label="Copiar link"
              onClick={async () => {
                await navigator.clipboard.writeText(url);
                try {
                  localStorage.setItem(`navalha:link-copiado:${slug}`, "1");
                } catch {}
                toast.success("Link copiado.");
              }}
            >
              <Copy className="size-4" />
            </Button>
            <Button asChild variant="outline" size="icon" aria-label="Abrir página">
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" />
              </a>
            </Button>
          </div>
        </div>
        {qr && (
          <div className="grid justify-items-center gap-2">
            <Image src={qr} alt="QR Code da página de agendamento" width={120} height={120} unoptimized className="rounded-[8px] border bg-white p-1" />
            <Button asChild variant="ghost" size="sm">
              <a href={qr} download={`qrcode-agendamento-${slug}.png`}>
                <Download className="size-4" /> Baixar QR Code
              </a>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
