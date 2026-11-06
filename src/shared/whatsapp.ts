/** Link wa.me com mensagem pronta. O número deve estar em E.164 sem "+" (ex.: 5511987654321). */
export function whatsappLink(phoneE164: string | null | undefined, text?: string): string {
  const digits = (phoneE164 ?? "").replace(/\D/g, "");
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${digits}${query}`;
}

/** Substitui {{variaveis}} de um modelo de mensagem. Variáveis sem valor ficam vazias. */
export function fillTemplate(body: string, vars: Record<string, string | number | null | undefined>): string {
  return body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, key: string) => {
    const value = vars[key];
    return value === null || value === undefined ? "" : String(value);
  });
}
