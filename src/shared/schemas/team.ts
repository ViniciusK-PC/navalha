import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";
import { normalizeWhatsapp, zEmail, zOptionalEmail, zOptionalText, zPercent, zRequiredText } from "@/shared/validators";
import { weeklyHoursSchema } from "@/shared/schemas/hours";

export const staffSchema = z.object({
  id: z.string().uuid().optional(),
  fullName: zRequiredText(100),
  nickname: zOptionalText(40),
  email: zOptionalEmail,
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || normalizeWhatsapp(v) !== null, messages.invalidWhatsapp),
  roleTitle: zOptionalText(60),
  isBarber: z.boolean(),
  calendarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida."),
  commissionServicePercent: zPercent,
  commissionProductPercent: zPercent,
  subscriptionCommission: z.string().optional(),
  acceptsOnlineBooking: z.boolean(),
  bio: zOptionalText(400),
  specialties: zOptionalText(200),
  photoUrl: z.string().nullable(),
  sendInvite: z.boolean().optional(),
  inviteRole: z.enum(["admin", "receptionist", "barber"]).optional(),
});
export type StaffInput = z.input<typeof staffSchema>;

export const workingHoursSchema = z.object({ staffMemberId: z.string().uuid(), days: weeklyHoursSchema });
export type WorkingHoursInput = z.input<typeof workingHoursSchema>;

export const timeOffSchema = z
  .object({
    staffMemberId: z.string().uuid(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de início."),
    startTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de fim."),
    endTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
    allDay: z.boolean(),
    reason: z.enum(["lunch", "day_off", "vacation", "appointment", "other"]),
    note: zOptionalText(200),
  })
  .refine(
    (d) =>
      `${d.endDate}T${d.allDay ? "23:59" : d.endTime || "23:59"}` > `${d.startDate}T${d.allDay ? "00:00" : d.startTime || "00:00"}`,
    { path: ["endDate"], message: "O fim precisa ser depois do início." },
  );
export type TimeOffInput = z.input<typeof timeOffSchema>;

export const staffServicesSchema = z.object({
  staffMemberId: z.string().uuid(),
  services: z.array(
    z.object({
      serviceId: z.string().uuid(),
      enabled: z.boolean(),
      price: z.string().optional(),
      durationMin: z
        .union([z.literal(""), z.coerce.number().int().min(5, "Mínimo 5 min.").max(480, "Máximo 8 horas.")])
        .optional(),
    }),
  ),
});
export type StaffServicesInput = z.input<typeof staffServicesSchema>;

export const inviteSchema = z.object({
  staffMemberId: z.string().uuid(),
  email: zEmail,
  role: z.enum(["admin", "receptionist", "barber"]),
});
export type InviteInput = z.input<typeof inviteSchema>;
