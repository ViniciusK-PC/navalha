import { z } from "zod";
import { isValidCnpj, isValidCpf, normalizeWhatsapp, onlyDigits, zOptionalEmail, zOptionalText, zPercent } from "@/shared/validators";
import { weeklyHoursSchema } from "@/shared/schemas/hours";
import { businessStepSchema } from "@/shared/schemas/onboarding";

export const organizationInfoSchema = businessStepSchema.extend({
  legalName: zOptionalText(120),
  document: z
    .string()
    .trim()
    .refine((v) => v === "" || (onlyDigits(v).length === 11 ? isValidCpf(v) : isValidCnpj(v)), "CPF ou CNPJ inválido."),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || normalizeWhatsapp(v) !== null, "Telefone inválido."),
  email: zOptionalEmail,
  instagram: zOptionalText(60),
  complement: zOptionalText(60),
  description: zOptionalText(600),
});
export type OrganizationInfoInput = z.input<typeof organizationInfoSchema>;

export const openingHoursSchema = z.object({ days: weeklyHoursSchema });
export type OpeningHoursInput = z.input<typeof openingHoursSchema>;

export const closedDateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
  reason: zOptionalText(80),
});

export const brandingSchema = z.object({
  accentColor: z
    .string()
    .trim()
    .refine((v) => v === "" || /^#[0-9a-fA-F]{6}$/.test(v), "Escolha uma cor válida."),
});

export const bookingSettingsSchema = z.object({
  onlineBookingEnabled: z.boolean(),
  operationMode: z.enum(["appointments", "walk_in", "both"]),
  slotIntervalMin: z.coerce.number().refine((v) => [10, 15, 20, 30].includes(v), "Escolha 10, 15, 20 ou 30 minutos."),
  minAdvanceMin: z.coerce.number().int().min(0, "Mínimo 0.").max(10080, "Máximo 7 dias."),
  maxAdvanceDays: z.coerce.number().int().min(1, "Mínimo 1 dia.").max(365, "Máximo 365 dias."),
  bufferMin: z.coerce.number().int().min(0, "Mínimo 0.").max(60, "Máximo 60 minutos."),
  allowChooseBarber: z.boolean(),
  cancelDeadlineHours: z.coerce.number().int().min(0, "Mínimo 0.").max(72, "Máximo 72 horas."),
  maxFutureBookingsPerClient: z.coerce.number().int().min(1, "Mínimo 1.").max(10, "Máximo 10."),
  blockAfterNoShows: z.coerce.number().int().min(0, "Mínimo 0.").max(10, "Máximo 10."),
  confirmationMessage: zOptionalText(300),
  googleReviewUrl: z
    .string()
    .trim()
    .refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "Cole o link completo (começando com https://)."),
});
export type BookingSettingsInput = z.input<typeof bookingSettingsSchema>;

export const paymentSettingsSchema = z
  .object({
    methods: z.array(z.object({ id: z.string().uuid(), feePercent: zPercent, isActive: z.boolean() })),
    pixKeyType: z.enum(["cpf", "cnpj", "email", "phone", "random"]).optional().or(z.literal("")),
    pixKey: zOptionalText(120),
    pixBeneficiaryName: zOptionalText(25),
    pixCity: zOptionalText(15),
    requireOpenCash: z.boolean(),
    maxDiscountPercentStaff: zPercent,
  })
  .superRefine((d, ctx) => {
    if (d.pixKey && !d.pixKeyType) ctx.addIssue({ code: "custom", path: ["pixKeyType"], message: "Selecione o tipo da chave." });
    if (d.pixKey && !d.pixBeneficiaryName) ctx.addIssue({ code: "custom", path: ["pixBeneficiaryName"], message: "Informe o nome do recebedor." });
    if (d.pixKey && !d.pixCity) ctx.addIssue({ code: "custom", path: ["pixCity"], message: "Informe a cidade." });
  });
export type PaymentSettingsInput = z.input<typeof paymentSettingsSchema>;

export const commissionSettingsSchema = z.object({
  commissionBase: z.enum(["gross", "net_of_fees"]),
  tipsToBarber: z.boolean(),
  subscriptionCommissionMode: z.enum(["fixed", "percent"]),
  /** Valor em reais (fixo) ou percentual, conforme o modo. */
  subscriptionCommissionValue: z.string().trim().min(1, "Informe o valor."),
});
export type CommissionSettingsInput = z.input<typeof commissionSettingsSchema>;

export const clubLoyaltySettingsSchema = z.object({
  clubToleranceDays: z.coerce.number().int().min(0, "Mínimo 0.").max(30, "Máximo 30 dias."),
  defaultReturnDays: z.coerce.number().int().min(7, "Mínimo 7 dias.").max(120, "Máximo 120 dias."),
});
export type ClubLoyaltySettingsInput = z.input<typeof clubLoyaltySettingsSchema>;

export const permissionSettingsSchema = z.object({
  barbersSeeClientPhone: z.boolean(),
  barbersCanCheckout: z.boolean(),
  barbersCanBlockTime: z.boolean(),
  barbersSeeTotalRevenue: z.boolean(),
});
export type PermissionSettingsInput = z.input<typeof permissionSettingsSchema>;

export const INTEGRATIONS = [
  { key: "whatsapp_api", title: "WhatsApp automático (API oficial)", text: "Confirmações e lembretes enviados sozinhos, sem abrir o WhatsApp." },
  { key: "custom_email", title: "E-mail personalizado", text: "E-mails saindo com o endereço e a marca da sua barbearia." },
  { key: "online_payments", title: "Pagamentos online e cobrança recorrente", text: "Asaas / Mercado Pago: Pix e cartão no agendamento e mensalidade do clube no automático." },
  { key: "google_calendar", title: "Google Agenda", text: "Sua agenda do Navalha aparecendo no Google Agenda." },
  { key: "ai", title: "Inteligência artificial", text: "Sugestões de horários, campanhas e respostas automáticas." },
  { key: "nfse", title: "Nota fiscal de serviço", text: "Emissão de NFS-e direto da comanda." },
] as const;
