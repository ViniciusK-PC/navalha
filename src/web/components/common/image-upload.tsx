"use client";

import { ImagePlus, Loader2 } from "lucide-react";
import Image from "next/image";
import { useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/shared/action-result";
import { cn } from "@/web/lib/utils";

/** Envia uma imagem por uma Server Action e mostra a prévia. */
export function ImageUpload({
  value,
  onChange,
  upload,
  label = "Enviar imagem",
  shape = "square",
  className,
}: {
  value: string | null;
  onChange: (url: string) => void;
  upload: (data: FormData) => Promise<ActionResult<{ url: string }>>;
  label?: string;
  shape?: "square" | "circle";
  className?: string;
}) {
  const [pending, start] = useTransition();

  return (
    <label
      className={cn(
        "relative flex size-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden border border-dashed bg-muted text-muted-foreground hover:border-primary focus-within:ring-2 focus-within:ring-ring",
        shape === "circle" ? "rounded-full" : "rounded-[14px]",
        className,
      )}
    >
      {pending ? (
        <Loader2 className="size-5 animate-spin" />
      ) : value ? (
        <Image src={value} alt="" fill sizes="80px" className="object-cover" unoptimized />
      ) : (
        <ImagePlus className="size-6" />
      )}
      <span className="sr-only">{label}</span>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const data = new FormData();
          data.append("file", file);
          start(async () => {
            const r = await upload(data);
            if (r.ok) {
              onChange(r.data.url);
              if (r.message) toast.success(r.message);
            } else toast.error(r.error);
          });
        }}
      />
    </label>
  );
}
