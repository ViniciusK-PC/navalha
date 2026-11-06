/** Resposta padrão das operações da API que alteram dados (ou podem falhar com mensagem para a pessoa). */
export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string>; status?: number };

/**
 * Quando uma operação termina bem e a tela deve ir para outro lugar (ex.: depois do login),
 * ela devolve `redirectTo` nos dados. O cliente da API faz a navegação.
 */
export type WithRedirect = { redirectTo: string };
