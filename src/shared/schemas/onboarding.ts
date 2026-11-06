import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { normalizeWhatsapp, zOptionalEmail, zOptionalText, zPercent, zRequiredText, zWhatsapp } from "@/shared/validators";
import { weeklyHoursSchema } from "@/shared/schemas/hours";

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB",
  "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use pelo menos 3 caracteres.")
  .max(48, "Use no máximo 48 caracteres.")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use apenas letras minúsculas, números e hífens.");

export const businessStepSchema = z.object({
  name: zRequiredText(80),
  whatsapp: zWhatsapp,
  cep: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{5}-?\d{3}$/.test(v), messages.invalidCep),
  street: zOptionalText(120),
  number: zOptionalText(20),
  district: zOptionalText(80),
  city: zRequiredText(80),
  state: z.enum(UFS, { message: "Selecione o estado." }),
  slug: slugSchema,
});
export type BusinessStepInput = z.input<typeof businessStepSchema>;

export const hoursStepSchema = z.object({
  days: weeklyHoursSchema,
  operationMode: z.enum(["appointments", "walk_in", "both"]),
});
export type HoursStepInput = z.input<typeof hoursStepSchema>;

export const servicesStepSchema = z.object({
  services: z
    .array(
      z.object({
        name: zRequiredText(80),
        category: z.string(),
        durationMin: z.coerce.number().int().min(5, "Mínimo 5 min.").max(480, "Máximo 8 horas."),
        price: z.string().min(1, messages.required),
        enabled: z.boolean(),
      }),
    )
    .max(40),
});
export type ServicesStepInput = z.input<typeof servicesStepSchema>;

export const teamStepSchema = z.object({
  ownerIsBarber: z.boolean(),
  ownerCommission: zPercent,
  members: z
    .array(
      z.object({
        fullName: zRequiredText(100),
        email: zOptionalEmail,
        commission: zPercent,
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      }),
    )
    .max(20),
});
export type TeamStepInput = z.input<typeof teamStepSchema>;

export const paymentsStepSchema = z
  .object({
    methods: z.array(z.object({ id: z.string().uuid(), feePercent: zPercent, isActive: z.boolean() })),
    pixKeyType: z.enum(["cpf", "cnpj", "email", "phone", "random"]).optional().or(z.literal("")),
    pixKey: zOptionalText(120),
    pixBeneficiaryName: zOptionalText(25),
    pixCity: zOptionalText(15),
  })
  .superRefine((d, ctx) => {
    if (d.pixKey && !d.pixKeyType) {
      ctx.addIssue({ code: "custom", path: ["pixKeyType"], message: "Selecione o tipo da chave." });
    }
    if (d.pixKey && !d.pixBeneficiaryName) {
      ctx.addIssue({ code: "custom", path: ["pixBeneficiaryName"], message: "Informe o nome do recebedor." });
    }
    if (d.pixKey && !d.pixCity) {
      ctx.addIssue({ code: "custom", path: ["pixCity"], message: "Informe a cidade." });
    }
  });
export type PaymentsStepInput = z.input<typeof paymentsStepSchema>;

export function whatsappOrNull(value: string): string | null {
  return normalizeWhatsapp(value);
}
