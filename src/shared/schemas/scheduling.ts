import { z } from "zod";
import { zOptionalText } from "@/shared/validators";

const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data.");
const zTimeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe o horário.");

export const appointmentSchema = z.object({
  clientId: z.string().uuid("Escolha o cliente."),
  staffMemberId: z.string().uuid("Escolha o profissional."),
  date: zDate,
  time: zTimeOfDay,
  serviceIds: z.array(z.string().uuid()).min(1, "Escolha pelo menos um serviço."),
  durationMin: z.union([z.literal(""), z.coerce.number().int().min(5).max(600)]).optional(),
  notes: zOptionalText(500),
  internalNotes: zOptionalText(500),
  confirmed: z.boolean().optional(),
});
export type AppointmentInput = z.input<typeof appointmentSchema>;

export const rescheduleSchema = z.object({
  appointmentId: z.string().uuid(),
  staffMemberId: z.string().uuid(),
  date: zDate,
  time: zTimeOfDay,
});
export type RescheduleInput = z.input<typeof rescheduleSchema>;

export const statusSchema = z.object({
  appointmentId: z.string().uuid(),
  status: z.enum(["scheduled", "confirmed", "arrived", "in_progress", "no_show", "cancelled"]),
  reason: zOptionalText(300),
});
export type StatusInput = z.input<typeof statusSchema>;

export const blockSchema = z
  .object({
    staffMemberId: z.string().uuid("Escolha o profissional."),
    date: zDate,
    start: zTimeOfDay,
    end: zTimeOfDay,
    reason: z.enum(["lunch", "day_off", "appointment", "other"]),
    note: zOptionalText(200),
    recursWeekly: z.boolean(),
  })
  .refine((d) => d.end > d.start, { path: ["end"], message: "O fim precisa ser depois do início." });
export type BlockInput = z.input<typeof blockSchema>;

export const waitlistSchema = z.object({
  clientId: z.string().uuid("Escolha o cliente."),
  date: zDate,
  period: z.enum(["morning", "afternoon", "evening", "any"]),
  serviceIds: z.array(z.string().uuid()),
  preferredStaffId: z.string().uuid().optional().or(z.literal("")),
  notes: zOptionalText(300),
});
export type WaitlistInput = z.input<typeof waitlistSchema>;

export const periodLabels = { morning: "Manhã", afternoon: "Tarde", evening: "Noite", any: "Qualquer horário" } as const;

export const appointmentStatusLabels = {
  scheduled: "Agendado",
  confirmed: "Confirmado",
  arrived: "Cliente chegou",
  in_progress: "Em atendimento",
  completed: "Concluído",
  no_show: "Faltou",
  cancelled: "Cancelado",
} as const;

export const appointmentStatusTone = {
  scheduled: "neutral",
  confirmed: "info",
  arrived: "violet",
  in_progress: "gold",
  completed: "success",
  no_show: "danger",
  cancelled: "neutral",
} as const;
