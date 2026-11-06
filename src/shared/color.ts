/** Cor de texto legível (escura ou branca) sobre a cor de fundo informada. */
export function readableTextOn(hex: string | null | undefined): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return "#18181b";
  const n = parseInt(m[1], 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  // Contraste com branco vs. com quase preto: escolhe o maior.
  const withWhite = 1.05 / (lum + 0.05);
  const withDark = (lum + 0.05) / 0.0593;
  return withWhite >= withDark ? "#ffffff" : "#18181b";
}

/** Estilo CSS que troca a cor de destaque (botões, seleção) pela cor da barbearia. */
export function accentStyle(hex: string | null | undefined): React.CSSProperties | undefined {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return undefined;
  return {
    ["--primary" as string]: hex,
    ["--primary-hover" as string]: hex,
    ["--primary-foreground" as string]: readableTextOn(hex),
    ["--ring" as string]: hex,
  };
}
