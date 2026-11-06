// Pix "copia e cola" estático (BR Code / EMV) — padrão do Banco Central.
// Importações relativas/nenhuma: roda também direto no Node (testes).

export type PixKeyType = "cpf" | "cnpj" | "email" | "phone" | "random";

function field(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, "0")}${value}`;
}

/** CRC16-CCITT-FALSE (polinômio 0x1021, inicial 0xFFFF), em 4 dígitos hexadecimais. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Remove acentos e caracteres fora do padrão do BR Code. */
function ascii(value: string, max: number): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 .,\-/]/g, "")
    .trim()
    .slice(0, max);
}

export function normalizePixKey(type: PixKeyType, key: string): string {
  const k = key.trim();
  switch (type) {
    case "cpf":
    case "cnpj":
      return k.replace(/\D/g, "");
    case "phone": {
      let d = k.replace(/\D/g, "");
      if (!d.startsWith("55")) d = `55${d}`;
      return `+${d}`;
    }
    case "email":
      return k.toLowerCase();
    default:
      return k;
  }
}

export function buildPixPayload(input: {
  key: string;
  keyType: PixKeyType;
  merchantName: string;
  merchantCity: string;
  amountCents?: number;
  txid?: string;
  description?: string;
}): string {
  const key = normalizePixKey(input.keyType, input.key);
  const account =
    field("00", "br.gov.bcb.pix") + field("01", key) + (input.description ? field("02", ascii(input.description, 40)) : "");
  const txid = (input.txid ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const parts = [
    field("00", "01"),
    field("26", account),
    field("52", "0000"),
    field("53", "986"),
    input.amountCents && input.amountCents > 0 ? field("54", (input.amountCents / 100).toFixed(2)) : "",
    field("58", "BR"),
    field("59", ascii(input.merchantName, 25) || "RECEBEDOR"),
    field("60", ascii(input.merchantCity, 15) || "BRASIL"),
    field("62", field("05", txid)),
  ].join("");
  const withCrcId = `${parts}6304`;
  return withCrcId + crc16(withCrcId);
}
