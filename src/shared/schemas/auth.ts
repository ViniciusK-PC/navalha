import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { zEmail, zPassword, zRequiredText, zWhatsapp } from "@/shared/validators";

export const signUpSchema = z
  .object({
    fullName: zRequiredText(100),
    organizationName: zRequiredText(80),
    email: zEmail,
    whatsapp: zWhatsapp,
    password: zPassword,
    confirmPassword: z.string().min(1, messages.required),
    acceptTerms: z.boolean().refine((v) => v, "Você precisa aceitar os termos para continuar."),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: messages.passwordMismatch,
  });
export type SignUpInput = z.input<typeof signUpSchema>;

export const signInSchema = z.object({
  email: zEmail,
  password: z.string().min(1, messages.required),
  redirectTo: z.string().optional(),
});
export type SignInInput = z.input<typeof signInSchema>;

export const emailOnlySchema = z.object({ email: zEmail });
export type EmailOnlyInput = z.input<typeof emailOnlySchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().min(10),
    password: zPassword,
    confirmPassword: z.string().min(1, messages.required),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: messages.passwordMismatch,
  });
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

export const acceptInviteSchema = z
  .object({
    token: z.string().min(10),
    fullName: zRequiredText(100),
    password: zPassword,
    confirmPassword: z.string().min(1, messages.required),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: messages.passwordMismatch,
  });
export type AcceptInviteInput = z.input<typeof acceptInviteSchema>;

/** Força da senha de 0 a 4, para o medidor do cadastro. */
export function passwordStrength(password: string): number {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  return score;
}
