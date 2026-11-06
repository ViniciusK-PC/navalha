import type { z } from "zod";
import type { ActionResult } from "@/shared/action-result";
import { messages } from "@/shared/i18n/pt-BR";

export type { ActionResult };

/**
 * Erro esperado, com mensagem em pt-BR para mostrar ao usuário.
 * `status` é o código HTTP da resposta (padrão 422; 401 = sem login; 403 = sem permissão; 404 = não existe).
 */
export class ActionError extends Error {
  constructor(
    message: string,
    public fieldErrors?: Record<string, string>,
    public status: number = 422,
  ) {
    super(message);
  }
}

/** Executa a ação e converte erros em resultado amigável. */
export async function runAction<T>(fn: () => Promise<T>, successMessage?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message: successMessage };
  } catch (error) {
    if (error instanceof ActionError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors, status: error.status };
    }
    console.error("[action]", error);
    return { ok: false, error: messages.generic, status: 500 };
  }
}

/** Valida a entrada no servidor; em caso de erro devolve os campos inválidos. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    throw new ActionError("Confira os campos destacados.", fieldErrors);
  }
  return result.data;
}

/** Código de violação de restrição única do Postgres. */
export function isUniqueViolation(error: unknown): boolean {
  return pgCode(error) === "23505";
}

export function isExclusionViolation(error: unknown): boolean {
  return pgCode(error) === "23P01";
}

function pgCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const e = error as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}
