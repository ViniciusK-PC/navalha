import type { Api } from "@/api/registry";
import { parseJsonWithDates } from "@/shared/json";

export type ApiCall = (moduleName: string, functionName: string, args: unknown[]) => Promise<unknown>;

/** Erro de chamada à API (sem conexão, sem permissão, falha inesperada…). A mensagem já está em pt-BR. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Monta `api.<módulo>.<função>(...args)` com os tipos da API real (importados só como tipo,
 * então nenhum código do servidor entra no pacote das telas).
 */
export function createApi(call: ApiCall): Api {
  const modules = new Map<string, unknown>();
  return new Proxy({} as Api, {
    get(_target, moduleName) {
      if (typeof moduleName !== "string") return undefined;
      if (!modules.has(moduleName)) {
        modules.set(
          moduleName,
          new Proxy(
            {},
            {
              get(_t, functionName) {
                if (typeof functionName !== "string" || functionName === "then") return undefined;
                return (...args: unknown[]) => call(moduleName, functionName, args);
              },
            },
          ),
        );
      }
      return modules.get(moduleName);
    },
  });
}

type Envelope = { ok?: unknown; error?: unknown; data?: unknown };

/** Interpreta a resposta: devolve o corpo (resultado normal ou ok:false devolvido pela função) ou lança ApiError. */
export async function readApiResponse(response: Response, genericMessage: string): Promise<unknown> {
  let body: unknown = null;
  try {
    body = parseJsonWithDates(await response.text());
  } catch {
    // corpo que não é JSON: cai na mensagem genérica abaixo
  }
  const envelope = (body && typeof body === "object" ? body : {}) as Envelope;
  const thrown = response.headers.get("x-api-thrown") === "1";
  if (!response.ok && (thrown || envelope.ok !== false)) {
    throw new ApiError(typeof envelope.error === "string" ? envelope.error : genericMessage, response.status);
  }
  return body;
}
