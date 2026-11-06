import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { zOptionalText, zRequiredText } from "@/shared/validators";

const optionalPercent = z
  .union([z.literal(""), z.coerce.number().min(0, "Mínimo 0%.").max(100, "Máximo 100%.")])
  .optional();

const optionalMinutes = z
  .union([z.literal(""), z.coerce.number().int().min(5, "Mínimo 5 min.").max(480, "Máximo 8 horas.")])
  .optional();

export const serviceSchema = z.object({
  id: z.string().uuid().optional(),
  name: zRequiredText(80),
  categoryId: z.string().optional(),
  description: zOptionalText(400),
  durationMin: z.coerce
    .number({ message: messages.required })
    .int()
    .min(5, "Mínimo 5 minutos.")
    .max(480, "Máximo 8 horas."),
  price: z.string().min(1, messages.required),
  priceFrom: z.boolean(),
  commissionPercent: optionalPercent,
  onlineBooking: z.boolean(),
  isActive: z.boolean(),
  imageUrl: z.string().nullable(),
  staff: z.array(
    z.object({
      staffMemberId: z.string().uuid(),
      enabled: z.boolean(),
      price: z.string().optional(),
      durationMin: optionalMinutes,
    }),
  ),
});
export type ServiceInput = z.input<typeof serviceSchema>;

export const categorySchema = z.object({
  id: z.string().uuid().optional(),
  name: zRequiredText(40),
});
export type CategoryInput = z.input<typeof categorySchema>;
