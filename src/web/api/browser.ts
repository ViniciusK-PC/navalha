import { isQueryName, API_BASE_PATH } from "@/shared/api-names";
import { messages } from "@/shared/i18n/pt-BR";
import { ApiError, createApi, readApiResponse } from "@/web/api/create-api";

/**
 * Cliente da API para componentes do navegador ("use client").
 * Uso: `const result = await api.clients.saveClient(values)`.
 *
 * Duas conveniências:
 * - depois de qualquer operação que altera dados, a tela atual é atualizada sozinha (veja ApiRefresher);
 * - se a operação devolver `redirectTo` nos dados (login, sair…), o navegador vai para lá.
 */

let refreshHandler: (() => void) | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

/** Registrado por <ApiRefresher /> para poder chamar router.refresh(). */
export function setApiRefreshHandler(handler: (() => void) | null) {
  refreshHandler = handler;
}

function scheduleRefresh() {
  if (refreshTimer || !refreshHandler) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refreshHandler?.();
  }, 0);
}

async function browserCall(moduleName: string, functionName: string, args: unknown[]): Promise<unknown> {
  const isForm = typeof FormData !== "undefined" && args[0] instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${API_BASE_PATH}/${moduleName}/${functionName}`, {
      method: "POST",
      credentials: "same-origin",
      headers: isForm ? undefined : { "content-type": "application/json" },
      body: isForm ? (args[0] as FormData) : JSON.stringify({ args }),
    });
  } catch {
    throw new ApiError(messages.offline, 0);
  }

  const body = await readApiResponse(response, messages.generic);

  const result = body as { ok?: boolean; data?: { redirectTo?: unknown } } | null;
  if (result?.ok === true && typeof result.data?.redirectTo === "string") {
    window.location.assign(result.data.redirectTo);
    return body;
  }
  if (response.ok && result?.ok !== false && !isQueryName(functionName)) scheduleRefresh();
  return body;
}

export const api = createApi(browserCall);
export { ApiError };
