"use client";

import { Copy } from "lucide-react";
import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/web/components/ui/button";
import { formatCurrency } from "@/shared/format";
import { buildPixPayload, type PixKeyType } from "@/shared/pix/brcode";

/** QR Code Pix + "copia e cola" para o valor exato, gerados a partir da chave da barbearia. */
export function PixCard({
  pix,
  amountCents,
  txid,
}: {
  pix: { key: string; keyType: PixKeyType; name: string; city: string };
  amountCents: number;
  txid: string;
}) {
  const payload = useMemo(
    () => buildPixPayload({ key: pix.key, keyType: pix.keyType, merchantName: pix.name, merchantCity: pix.city, amountCents, txid }),
    [pix, amountCents, txid],
  );
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    void QRCode.toDataURL(payload, { margin: 1, width: 220 }).then(setQr);
  }, [payload]);

  return (
    <div className="grid justify-items-center gap-3 rounded-[14px] border bg-white p-4 text-center text-zinc-900">
      <p className="text-sm font-medium">Pix · {formatCurrency(amountCents)}</p>
      {qr ? <Image src={qr} alt="QR Code Pix" width={200} height={200} unoptimized /> : <div className="size-[200px] animate-pulse rounded bg-zinc-100" />}
      <div className="flex w-full flex-col gap-2">
        <Button
          type="button"
          variant="outline"
          className="w-full border-zinc-300 bg-white text-zinc-900"
          onClick={async () => {
            await navigator.clipboard.writeText(payload);
            toast.success("Pix copia e cola copiado.");
          }}
        >
          <Copy className="size-4" /> Copiar Pix copia e cola
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="w-full text-zinc-600"
          onClick={async () => {
            await navigator.clipboard.writeText(pix.key);
            toast.success("Chave Pix copiada.");
          }}
        >
          Copiar chave Pix ({pix.key})
        </Button>
      </div>
    </div>
  );
}
