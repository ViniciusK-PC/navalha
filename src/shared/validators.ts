import { z } from "zod";
import { messages } from "@/shared/i18n/pt-BR";

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Normaliza um WhatsApp brasileiro para E.164 sem "+" (ex.: 5511987654321).
 * Retorna null se não for um celular/fixo válido com DDD.
 */
export function normalizeWhatsapp(value: string): string | null {
  let digits = onlyDigits(value);
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) digits = digits.slice(2);
  if (digits.length !== 10 && digits.length !== 11) return null;
  const ddd = Number(digits.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  if (digits.length === 11 && digits[2] !== "9") return null;
  return `55${digits}`;
}

export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

export function isValidCnpj(value: string): boolean {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const calc = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, w, i) => acc + Number(cnpj[i]) * w, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return calc(12) === Number(cnpj[12]) && calc(13) === Number(cnpj[13]);
}

/** Texto sem acentos e minúsculo, para busca ("João" → "joao"). */
export function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function slugify(value: string): string {
  return normalizeSearch(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

// ---- Campos zod reutilizáveis (mensagens em pt-BR) ----

export const zRequiredText = (max = 120) =>
  z.string().trim().min(1, messages.required).max(max, `Use no máximo ${max} caracteres.`);

export const zOptionalText = (max = 500) =>
  z.string().trim().max(max, `Use no máximo ${max} caracteres.`).optional().or(z.literal(""));

export const zEmail = z.string().trim().toLowerCase().min(1, messages.required).email(messages.invalidEmail);

export const zOptionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .email(messages.invalidEmail)
  .optional()
  .or(z.literal(""));

export const zWhatsapp = z
  .string()
  .trim()
  .min(1, messages.required)
  .refine((v) => normalizeWhatsapp(v) !== null, messages.invalidWhatsapp);

export const zPassword = z
  .string()
  .min(8, messages.weakPassword)
  .regex(/[A-Za-z]/, messages.weakPassword)
  .regex(/\d/, messages.weakPassword);

export const zTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe um horário válido (HH:MM).");

export const zPercent = z.coerce
  .number({ message: "Informe um número." })
  .min(0, "O valor mínimo é 0%.")
  .max(100, "O valor máximo é 100%.");
