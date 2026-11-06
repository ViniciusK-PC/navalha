"use client";

import { ArrowLeft } from "lucide-react";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import type { WizardNav } from "@/web/features/onboarding/components/onboarding-wizard";

/** Rodapé fixo dos passos: Voltar · Pular por enquanto · Continuar. */
export function StepFooter({
  nav,
  pending,
  showBack = true,
  submitLabel = "Continuar",
}: {
  nav: WizardNav;
  pending: boolean;
  showBack?: boolean;
  submitLabel?: string;
}) {
  return (
    <div className="sticky bottom-0 -mx-4 mt-8 flex items-center gap-2 border-t bg-background/95 px-4 py-4 backdrop-blur sm:static sm:mx-0 sm:border-none sm:bg-transparent sm:px-0 sm:py-0">
      {showBack && (
        <Button type="button" variant="ghost" onClick={nav.back} disabled={pending}>
          <ArrowLeft className="size-4" /> Voltar
        </Button>
      )}
      <div className="ml-auto flex items-center gap-2">
        {nav.skip && (
          <Button type="button" variant="ghost" onClick={nav.skip} disabled={pending || nav.skipping}>
            Pular por enquanto
          </Button>
        )}
        <SubmitButton loading={pending}>{submitLabel}</SubmitButton>
      </div>
    </div>
  );
}
