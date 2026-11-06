import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { zOptionalEmail, zOptionalText, zRequiredText, zWhatsapp } from "@/shared/validators";

export const publicBookingSchema = z.object({
  slug: z.string().min(1).max(60),
  serviceIds: z.array(z.string().uuid()).min(1, "Escolha pelo menos um serviço.").max(5),
  staffMemberId: z.string().uuid().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  fullName: zRequiredText(100),
  whatsapp: zWhatsapp,
  email: zOptionalEmail,
  notes: zOptionalText(300),
  privacyConsent: z.boolean().refine((v) => v, "Você precisa aceitar a política de privacidade."),
  marketingConsent: z.boolean(),
  website: z.string().max(0, "Envio inválido.").optional(), // armadilha para robôs (campo escondido)
});
export type PublicBookingInput = z.input<typeof publicBookingSchema>;

export const publicWaitlistSchema = z.object({
  slug: z.string().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  serviceIds: z.array(z.string().uuid()).max(5),
  staffMemberId: z.string().uuid().nullable(),
  fullName: zRequiredText(100),
  whatsapp: zWhatsapp,
  website: z.string().max(0).optional(),
});
export type PublicWaitlistInput = z.input<typeof publicWaitlistSchema>;

export const reviewSchema = z.object({
  token: z.string().min(10),
  rating: z.number().int().min(1, "Escolha de 1 a 5 estrelas.").max(5),
  tags: z.array(z.string().max(30)).max(6),
  comment: zOptionalText(600),
});
export type ReviewInput = z.input<typeof reviewSchema>;

export const subscriptionRequestSchema = z.object({
  slug: z.string().min(1).max(60),
  planId: z.string().uuid(),
  fullName: zRequiredText(100),
  whatsapp: zWhatsapp,
  website: z.string().max(0).optional(),
});
export type SubscriptionRequestInput = z.input<typeof subscriptionRequestSchema>;

export const REVIEW_TAGS = ["Pontualidade", "Atendimento", "Resultado do corte", "Ambiente", "Limpeza"] as const;

export const requiredMessage = messages.required;
