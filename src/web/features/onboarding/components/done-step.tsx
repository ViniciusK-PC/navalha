"use client";

import { FlaskConical, Loader2, PartyPopper } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { BookingLinkCard } from "@/web/components/common/booking-link-card";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent } from "@/web/components/ui/card";
import type { WizardNav } from "@/web/features/onboarding/components/onboarding-wizard";
import { StepFooter } from "@/web/features/onboarding/components/step-footer";
import { api } from "@/web/api/browser";

export function DoneStep({ nav, slug }: { nav: WizardNav; slug: string }) {
  const [pending, start] = useTransition();
  const [seeding, startSeed] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => void (await api.onboarding.completeOnboarding()));
      }}
    >
      <Card>
        <CardContent className="flex flex-col items-center p-8 text-center">
          <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-primary-soft text-accent-text">
            <PartyPopper className="size-7" aria-hidden />
          </div>
          <h2 className="text-xl font-semibold">Sua barbearia está configurada!</h2>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Horários, serviços, equipe e formas de pagamento estão salvos. Você pode ajustar tudo isso quando quiser
            pelo menu do painel.
          </p>
        </CardContent>
      </Card>
      <div className="mt-4">
        <BookingLinkCard slug={slug} />
      </div>
      <Card className="mt-4 border-dashed">
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <FlaskConical className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden />
            <div>
              <p className="font-medium">Explorar com dados de demonstração</p>
              <p className="text-sm text-muted-foreground">
                Veja o sistema funcionando com uma equipe, clientes e 90 dias de atendimentos de exemplo. Dá para remover tudo depois com um clique.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={seeding || pending}
            onClick={() =>
              startSeed(async () => {
                const r = await api.demo.seedDemoData();
                if (!r.ok) {
                  toast.error(r.error);
                  return;
                }
                await api.onboarding.completeOnboarding();
              })
            }
          >
            {seeding && <Loader2 className="size-4 animate-spin" />}
            {seeding ? "Criando exemplos…" : "Explorar com exemplos"}
          </Button>
        </CardContent>
      </Card>
      <StepFooter nav={{ ...nav, skip: undefined }} pending={pending} submitLabel="Começar do zero" />
    </form>
  );
}
