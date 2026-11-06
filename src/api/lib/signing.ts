import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Links assinados (ex.: /a/<id>.<assinatura>) — não precisam ser guardados no banco e podem
 * ser recriados a qualquer momento (lembretes no WhatsApp). Em produção APP_SECRET é obrigatória.
 */
let cached: Buffer | null = null;

function secret(): Buffer {
  if (cached) return cached;
  if (process.env.APP_SECRET) {
    cached = Buffer.from(process.env.APP_SECRET);
    return cached;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("APP_SECRET não está configurada. Defina um texto aleatório longo nas variáveis de ambiente (veja o README).");
  }
  // Só no computador: valor fixo de desenvolvimento (links de teste não valem em produção).
  cached = Buffer.from("navalha-segredo-somente-para-desenvolvimento");
  return cached;
}

function signature(purpose: string, id: string): string {
  return createHmac("sha256", secret()).update(`${purpose}:${id}`).digest("base64url").slice(0, 24);
}

export function signId(purpose: string, id: string): string {
  return `${id}.${signature(purpose, id)}`;
}

/** Devolve o id se a assinatura for válida. */
export function verifySignedId(purpose: string, token: string): string | null {
  const [id, sig] = token.split(".");
  if (!id || !sig || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const expected = Buffer.from(signature(purpose, id));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given) ? id : null;
}
