import { z } from "zod";
import { weekdayLabels } from "@/shared/i18n/pt-BR";
import { zTime } from "@/shared/validators";

export type Interval = { start: string; end: string };
export type DayHours = { weekday: number; open: boolean; intervals: Interval[] };

export const weeklyHoursSchema = z
  .array(
    z.object({
      weekday: z.number().int().min(0).max(6),
      open: z.boolean(),
      intervals: z.array(z.object({ start: zTime, end: zTime })),
    }),
  )
  .length(7)
  .superRefine((days, ctx) => {
    days.forEach((day, i) => {
      if (!day.open) return;
      if (day.intervals.length === 0) {
        ctx.addIssue({ code: "custom", path: [i], message: `Informe o horário de ${weekdayLabels[day.weekday]}.` });
        return;
      }
      const sorted = [...day.intervals].sort((a, b) => a.start.localeCompare(b.start));
      sorted.forEach((iv, j) => {
        if (iv.end <= iv.start) {
          ctx.addIssue({
            code: "custom",
            path: [i],
            message: `${weekdayLabels[day.weekday]}: o fim precisa ser depois do início.`,
          });
        }
        if (j > 0 && iv.start < sorted[j - 1].end) {
          ctx.addIssue({
            code: "custom",
            path: [i],
            message: `${weekdayLabels[day.weekday]}: os intervalos não podem se sobrepor.`,
          });
        }
      });
    });
  });

/** Converte linhas do banco (weekday/start/end) para o formato do editor, segunda primeiro. */
export function rowsToWeek(rows: { weekday: number; startTime: string; endTime: string }[]): DayHours[] {
  return [1, 2, 3, 4, 5, 6, 0].map((weekday) => {
    const intervals = rows
      .filter((r) => r.weekday === weekday)
      .map((r) => ({ start: r.startTime.slice(0, 5), end: r.endTime.slice(0, 5) }))
      .sort((a, b) => a.start.localeCompare(b.start));
    return { weekday, open: intervals.length > 0, intervals: intervals.length ? intervals : [{ start: "09:00", end: "18:00" }] };
  });
}

export function weekToRows(days: DayHours[]): { weekday: number; startTime: string; endTime: string }[] {
  return days
    .filter((d) => d.open)
    .flatMap((d) => d.intervals.map((iv) => ({ weekday: d.weekday, startTime: iv.start, endTime: iv.end })));
}
