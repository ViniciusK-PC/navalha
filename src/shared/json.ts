const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/**
 * O JSON não tem tipo "data": ao ler, textos no formato ISO completo (2026-10-27T13:00:00.000Z)
 * voltam a ser Date. Usado nos dois sentidos da API (argumentos e respostas).
 */
export function parseJsonWithDates(text: string): unknown {
  if (!text) return null;
  return JSON.parse(text, (_key, value) => (typeof value === "string" && ISO_DATE.test(value) ? new Date(value) : value));
}
