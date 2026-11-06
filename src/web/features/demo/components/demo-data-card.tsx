"use client";

import { FlaskConical, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import { api } from "@/web/api/browser";

/** "Explorar com dados de demonstração": preenche todos os módulos com dados fictícios. */
export function DemoDataCard({ compact = false, onDone }: { compact?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-accent-text">
            <FlaskConical className="size-5" aria-hidden />
          </span>
          <div>
            <p className="font-medium">Explorar com dados de demonstração</p>
            <p className="text-sm text-muted-foreground">
              {compact
                ? "Veja o sistema funcionando com uma barbearia de exemplo. Dá para remover tudo com um clique."
                : "Cria equipe, clientes, 90 dias de atendimentos, clube, fidelidade, comissões e despesas de exemplo. Seus dados reais não são alterados."}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await api.demo.seedDemoData();
              if (r.ok) {
                toast.success(r.message);
                onDone?.();
                router.refresh();
              } else toast.error(r.error);
            })
          }
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <FlaskConical className="size-4" />}
          {pending ? "Criando… (leva alguns segundos)" : "Criar dados de exemplo"}
        </Button>
      </CardContent>
    </Card>
  );
}

/** Faixa no topo do painel enquanto houver dados de demonstração. */
export function DemoBanner({ canRemove }: { canRemove: boolean }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem("navalha:demo-banner") === "1");
    } catch {}
  }, []);
  if (hidden) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-primary/40 bg-primary-soft px-4 py-2.5 text-sm">
      <span>Você está usando dados de demonstração.</span>
      <span className="flex items-center gap-1">
        {canRemove && (
          <Button size="sm" variant="outline" className="bg-card" onClick={() => setConfirm(true)}>
            Remover dados de demonstração
          </Button>
        )}
        <Button
          size="icon"
          variant="ghost"
          aria-label="Fechar aviso"
          onClick={() => {
            setHidden(true);
            try {
              sessionStorage.setItem("navalha:demo-banner", "1");
            } catch {}
          }}
        >
          <X className="size-4" />
        </Button>
      </span>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Remover os dados de demonstração?"
        description="Tudo o que foi criado como exemplo (equipe, clientes, atendimentos, comandas, clube…) será apagado. Seus dados reais continuam."
        confirmLabel="Remover"
        destructive
        onConfirm={async () => {
          const r = await api.demo.clearDemoData();
          if (r.ok) {
            toast.success(r.message);
            router.refresh();
          } else toast.error(r.error);
        }}
      />
    </div>
  );
}
