"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { setApiRefreshHandler } from "@/web/api/browser";

/** Depois de salvar/alterar algo pela API, recarrega os dados da tela atual (substitui o antigo revalidatePath). */
export function ApiRefresher() {
  const router = useRouter();
  useEffect(() => {
    setApiRefreshHandler(() => router.refresh());
    return () => setApiRefreshHandler(null);
  }, [router]);
  return null;
}
