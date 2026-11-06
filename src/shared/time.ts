import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { TIMEZONE } from "@/shared/format";

/** "2026-11-14" + "15:30" no horário de Brasília → Date (UTC). */
export function zonedDateTime(date: string, time: string): Date {
  return fromZonedTime(`${date}T${time.length === 5 ? `${time}:00` : time}`, TIMEZONE);
}

/** Data de hoje em Brasília no formato yyyy-MM-dd. */
export function todayISO(now = new Date()): string {
  return formatInTimeZone(now, TIMEZONE, "yyyy-MM-dd");
}

export function toISODate(date: Date): string {
  return formatInTimeZone(date, TIMEZONE, "yyyy-MM-dd");
}

export function toTimeOfDay(date: Date): string {
  return formatInTimeZone(date, TIMEZONE, "HH:mm");
}
