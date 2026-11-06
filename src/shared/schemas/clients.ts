import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { isValidCpf, zOptionalEmail, zOptionalText, zRequiredText, zWhatsapp } from "@/shared/validators";

export const CLIENT_SOURCES = ["instagram", "referral", "google", "walk_by", "online_booking", "other"] as const;

export const clientSourceLabels: Record<(typeof CLIENT_SOURCES)[number], string> = {
  instagram: "Instagram",
  referral: "Indicação",
  google: "Google",
  walk_by: "Passou na frente",
  online_booking: "Página de agendamento",
  other: "Outro",
};

export const clientSchema = z.object({
  id: z.string().uuid().optional(),
  fullName: zRequiredText(100),
  phoneWhatsapp: zWhatsapp,
  email: zOptionalEmail,
  birthDate: z
    .string()
    .optional()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida."),
  cpf: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isValidCpf(v), messages.invalidCpf),
  gender: zOptionalText(30),
  source: z.enum(CLIENT_SOURCES).optional().or(z.literal("")),
  preferredStaffId: z.string().uuid().optional().or(z.literal("")),
  tags: zOptionalText(200),
  notes: zOptionalText(1000),
  marketingConsent: z.boolean(),
});
export type ClientInput = z.input<typeof clientSchema>;

export const HAIR_FIELDS = [
  { key: "sides", label: "Máquina / altura nas laterais", placeholder: "Ex.: máquina 1" },
  { key: "fade", label: "Tipo de degradê", placeholder: "Baixo, médio, alto, navalhado" },
  { key: "top", label: "Em cima", placeholder: "Tesoura, máquina 4…" },
  { key: "design", label: "Risco / desenho", placeholder: "Ex.: risco do lado esquerdo" },
  { key: "finish", label: "Finalização e produto", placeholder: "Ex.: pomada matte" },
] as const;

export const BEARD_FIELDS = [
  { key: "style", label: "Estilo da barba", placeholder: "Ex.: lenhador, cavanhaque" },
  { key: "outline", label: "Contorno", placeholder: "Ex.: alinhado, natural" },
  { key: "razor", label: "Navalha", placeholder: "Sim / não" },
] as const;

export const preferencesSchema = z.object({
  clientId: z.string().uuid(),
  hair: z.record(z.string(), z.string().max(120)),
  beard: z.record(z.string(), z.string().max(120)),
  sensitivities: zOptionalText(300),
  notes: zOptionalText(1000),
});
export type PreferencesInput = z.input<typeof preferencesSchema>;

export const noteSchema = z.object({ clientId: z.string().uuid(), content: zRequiredText(1000) });
export type NoteInput = z.input<typeof noteSchema>;

export const importRowSchema = z.object({
  fullName: z.string(),
  phoneWhatsapp: z.string(),
  email: z.string().optional(),
  birthDate: z.string().optional(),
  notes: z.string().optional(),
});
export type ImportRow = z.input<typeof importRowSchema>;
