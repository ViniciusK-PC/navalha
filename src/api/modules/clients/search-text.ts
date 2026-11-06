import { normalizeSearch } from "@/shared/validators";

/** Texto de busca do cliente: nome, telefone e e-mail sem acentos e em minúsculas. */
export function buildSearchText(fullName: string, phone: string, email?: string | null): string {
  return normalizeSearch(`${fullName} ${phone} ${email ?? ""}`);
}
