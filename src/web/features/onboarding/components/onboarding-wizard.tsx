"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Logo } from "@/web/components/common/logo";
import { Progress } from "@/web/components/ui/progress";
import type { DayHours } from "@/shared/schemas/hours";
import type { BusinessStepInput } from "@/shared/schemas/onboarding";
import { BusinessStep } from "@/web/features/onboarding/components/business-step";
import { DoneStep } from "@/web/features/onboarding/components/done-step";
import { HoursStep } from "@/web/features/onboarding/components/hours-step";
import { PaymentsStep, type PaymentsData } from "@/web/features/onboarding/components/payments-step";
import { ServicesStep, type SuggestedService } from "@/web/features/onboarding/components/services-step";
import { TeamStep } from "@/web/features/onboarding/components/team-step";
import { toast } from "sonner";
import { api } from "@/web/api/browser";

const STEPS = [
  { title: "Sua barbearia", description: "Dados básicos e o link da sua página de agendamento." },
  { title: "Horário de funcionamento", description: "Dias e horários em que a barbearia atende." },
  { title: "Serviços", description: "O que você oferece, quanto tempo leva e quanto custa." },
  { title: "Equipe", description: "Quem atende na barbearia." },
  { title: "Pagamentos", description: "Formas de pagamento aceitas, taxas da maquininha e chave Pix." },
  { title: "Tudo pronto!", description: "Sua barbearia está configurada." },
];

export type WizardNav = {
  next: () => void;
  back: () => void;
  skip?: () => void;
  skipping: boolean;
};

export function OnboardingWizard(props: {
  step: number;
  savedStep: number;
  userName: string;
  business: BusinessStepInput & { logoUrl: string | null };
  hours: { days: DayHours[]; operationMode: "appointments" | "walk_in" | "both" };
  existingServices: { name: string; priceCents: number; durationMin: number }[];
  suggestedServices: readonly SuggestedService[];
  ownerHasStaff: boolean;
  otherStaff: string[];
  payments: PaymentsData;
}) {
  const router = useRouter();
  const [skipping, startSkip] = useTransition();
  const { step } = props;
  const meta = STEPS[step - 1];

  const go = (n: number) => router.push(`/app/onboarding?passo=${n}`);
  const nav: WizardNav = {
    next: () => go(step + 1),
    back: () => go(step - 1),
    skipping,
    skip:
      step >= 3 && step <= 5
        ? () =>
            startSkip(async () => {
              const r = await api.onboarding.skipStep(step);
              if (r.ok) go(step + 1);
              else toast.error(r.error);
            })
        : undefined,
  };

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-4">
          <Logo />
          <span className="text-sm text-muted-foreground tabular-nums">
            Passo {step} de {STEPS.length}
          </span>
        </div>
        <Progress value={(step / STEPS.length) * 100} className="h-1 rounded-none" aria-label="Progresso da configuração" />
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        {step === 1 && (
          <p className="mb-2 text-sm font-medium text-accent-text">
            Olá, {props.userName.split(" ")[0]}! Vamos deixar sua barbearia pronta em poucos minutos.
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{meta.title}</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">{meta.description}</p>

        {step === 1 && <BusinessStep initial={props.business} nav={nav} />}
        {step === 2 && <HoursStep initial={props.hours} nav={nav} />}
        {step === 3 && (
          <ServicesStep existing={props.existingServices} suggestions={props.suggestedServices} nav={nav} />
        )}
        {step === 4 && <TeamStep ownerHasStaff={props.ownerHasStaff} otherStaff={props.otherStaff} nav={nav} />}
        {step === 5 && <PaymentsStep initial={props.payments} nav={nav} />}
        {step === 6 && <DoneStep nav={nav} slug={props.business.slug} />}
      </main>
    </div>
  );
}
