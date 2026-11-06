"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { saasPlanLabels, saasStatusLabels } from "@/shared/i18n/pt-BR";
import { api } from "@/web/api/browser";

export function SubscriptionEditor({ organizationId, initial }: { organizationId: string; initial: { plan: string; status: string; trialEndsAt: string } }) {
  const [plan, setPlan] = useState(initial.plan);
  const [status, setStatus] = useState(initial.status);
  const [trial, setTrial] = useState(initial.trialEndsAt);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Field label="Plano">
        <Select value={plan} onValueChange={setPlan}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(saasPlanLabels).map(([k, l]) => (
              <SelectItem key={k} value={k}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Situação">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(saasStatusLabels).map(([k, l]) => (
              <SelectItem key={k} value={k}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Fim do teste grátis">
        <Input type="date" value={trial} onChange={(e) => setTrial(e.target.value)} />
      </Field>
      <div className="sm:col-span-3">
        <SubmitButton
          type="button"
          loading={pending}
          onClick={() =>
            start(async () => {
              const r = await api.platform.updateOrganizationSubscription({
                organizationId,
                plan: plan as "trial",
                status: status as "trialing",
                trialEndsAt: trial,
              });
              if (r.ok) toast.success(r.message);
              else toast.error(r.error);
            })
          }
        >
          Salvar assinatura
        </SubmitButton>
      </div>
    </div>
  );
}

export function PlanRequestActions({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const run = (d: "handled" | "dismissed") =>
    start(async () => {
      const r = await api.platform.resolvePlanRequest(id, d);
      if (r.ok) toast.success(r.message);
      else toast.error(r.error);
    });
  return (
    <div className="flex gap-1">
      <Button size="sm" disabled={pending} onClick={() => run("handled")}>
        Aplicar plano
      </Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run("dismissed")}>
        Descartar
      </Button>
    </div>
  );
}
