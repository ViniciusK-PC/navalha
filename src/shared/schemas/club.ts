import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { zOptionalText, zRequiredText } from "@/shared/validators";

export const planSchema = z.object({
  id: z.string().uuid().optional(),
  name: zRequiredText(60),
  description: zOptionalText(300),
  price: z.string().min(1, messages.required),
  minDaysBetweenUses: z.coerce.number().int().min(0).max(60),
  allowedWeekdays: z.array(z.number().int().min(0).max(6)),
  services: z
    .array(
      z.object({
        serviceId: z.string().uuid(),
        enabled: z.boolean(),
        quantity: z.union([z.literal(""), z.coerce.number().int().min(1, "Mínimo 1.").max(60)]).optional(),
      }),
    )
    .refine((s) => s.some((x) => x.enabled), "Escolha pelo menos um serviço incluído."),
  staffIds: z.array(z.string().uuid()),
  isActive: z.boolean(),
  showPublic: z.boolean(),
});
export type PlanInput = z.input<typeof planSchema>;

export const subscriptionSchema = z.object({
  clientId: z.string().uuid("Escolha o cliente."),
  planId: z.string().uuid("Escolha o plano."),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de início."),
  dueDay: z.coerce.number().int().min(1, "Dia entre 1 e 31.").max(31, "Dia entre 1 e 31."),
  price: z.string().optional(),
});
export type SubscriptionInput = z.input<typeof subscriptionSchema>;

export const subscriptionStatusLabels = {
  active: "Ativa",
  past_due: "Pendente",
  suspended: "Suspensa",
  paused: "Pausada",
  cancelled: "Cancelada",
} as const;

export const subscriptionStatusTone = {
  active: "success",
  past_due: "warning",
  suspended: "danger",
  paused: "neutral",
  cancelled: "neutral",
} as const;
