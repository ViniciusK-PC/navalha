"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/web/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-5 px-4 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-destructive-soft text-destructive">
        <TriangleAlert className="size-7" aria-hidden />
      </div>
      <div>
        <h1 className="text-2xl font-semibold">Algo deu errado</h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Não foi possível carregar esta página. Tente novamente; se o problema continuar, recarregue o navegador.
        </p>
      </div>
      <Button onClick={reset}>Tentar novamente</Button>
    </div>
  );
}
