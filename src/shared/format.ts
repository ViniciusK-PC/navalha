import { formatDistanceToNowStrict } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { ptBR } from "date-fns/locale";

export const TIMEZONE = "America/Sao_Paulo";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** 4590 → "R$ 45,90" */
export function formatCurrency(cents: number): string {
  return currency.format(cents / 100);
}

/** "R$ 45,90" | "45,90" | "45" → 4590 */
export function parseCurrencyToCents(value: string): number {
  const digits = value.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
  const parsed = Number.parseFloat(digits);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

/** Centavos → "45,90" (para preencher campos de valor). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function formatDate(date: Date | string): string {
  return formatInTimeZone(toDate(date), TIMEZONE, "dd/MM/yyyy", { locale: ptBR });
}

export function formatDateTime(date: Date | string): string {
  return formatInTimeZone(toDate(date), TIMEZONE, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
}

export function formatTime(date: Date | string): string {
  return formatInTimeZone(toDate(date), TIMEZONE, "HH:mm", { locale: ptBR });
}

/** "há 3 dias" */
export function formatRelative(date: Date | string): string {
  return formatDistanceToNowStrict(toDate(date), { locale: ptBR, addSuffix: true });
}

/** 70 → "1h10"; 45 → "45 min" */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/** "5511987654321" → "(11) 98765-4321" */
export function formatPhone(value: string | null | undefined): string {
  if (!value) return "";
  let digits = value.replace(/\D/g, "");
  if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2);
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return value;
}

/** "09:00:00" → "09:00" */
export function formatTimeOfDay(value: string): string {
  return value.slice(0, 5);
}

/** Saudação conforme o horário de Brasília. */
export function greeting(now = new Date()): string {
  const hour = Number(formatInTimeZone(now, TIMEZONE, "H"));
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

export function formatLongDate(now = new Date()): string {
  return formatInTimeZone(now, TIMEZONE, "EEEE, d 'de' MMMM", { locale: ptBR });
}

function toDate(date: Date | string): Date {
  return typeof date === "string" ? new Date(date) : date;
}
