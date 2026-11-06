"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";

/** Mostra avisos vindos de redirecionamentos (?erro=… / ?aviso=…) e limpa a URL. */
export function UrlToasts({ messages }: { messages: Record<string, { type: "success" | "error"; text: string }> }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    let shown = false;
    for (const [key, msg] of Object.entries(messages)) {
      const [param, value] = key.split("=");
      if (params.get(param) === value) {
        toast[msg.type](msg.text);
        shown = true;
      }
    }
    if (shown) router.replace(pathname, { scroll: false });
  }, [params, messages, router, pathname]);

  return null;
}
