import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { normalizeWhatsapp, zPassword, zRequiredText } from "@/shared/validators";

export const profileSchema = z.object({
  fullName: zRequiredText(100),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || normalizeWhatsapp(v) !== null, messages.invalidWhatsapp),
});
export type ProfileInput = z.input<typeof profileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, messages.required),
    newPassword: zPassword,
    confirmPassword: z.string().min(1, messages.required),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: messages.passwordMismatch,
  });
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
