import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { zEmail, zOptionalEmail, zPassword, zRequiredText, zWhatsapp } from "@/shared/validators";

export const clientAccountSchema = z
  .object({
    token: z.string().min(10),
    email: zEmail,
    password: zPassword,
    confirmPassword: z.string().min(1, messages.required),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ["confirmPassword"], message: messages.passwordMismatch });
export type ClientAccountInput = z.input<typeof clientAccountSchema>;

export const clientProfileSchema = z.object({
  fullName: zRequiredText(100),
  whatsapp: zWhatsapp,
  email: zOptionalEmail,
  birthDate: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida."),
  marketing: z.boolean(),
});
export type ClientProfileInput = z.input<typeof clientProfileSchema>;
