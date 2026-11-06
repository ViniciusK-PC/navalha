/**
 * Convenção da API: funções de LEITURA começam com get/find/search/load/fetch/check/list.
 * Todas as outras alteram dados — depois delas, as telas se atualizam sozinhas.
 */
const QUERY_PREFIX = /^(get|find|search|load|fetch|check|list)[A-Z]/;

export function isQueryName(functionName: string): boolean {
  return QUERY_PREFIX.test(functionName);
}

export const API_BASE_PATH = "/api/v1";
