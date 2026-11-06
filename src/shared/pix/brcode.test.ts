// node --test src/lib/pix/brcode.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPixPayload, crc16, normalizePixKey } from "./brcode.ts";

test("CRC do exemplo oficial do Manual do BR Code (Banco Central)", () => {
  const body =
    "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
  assert.equal(crc16(body), "1D3D");
});

test("gera o exemplo oficial completo", () => {
  const payload = buildPixPayload({
    key: "123e4567-e12b-12d1-a456-426655440000",
    keyType: "random",
    merchantName: "Fulano de Tal",
    merchantCity: "BRASILIA",
  });
  assert.equal(
    payload,
    "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D",
  );
});

test("inclui valor, txid, remove acentos e o CRC confere", () => {
  const payload = buildPixPayload({
    key: "(48) 99123-4567",
    keyType: "phone",
    merchantName: "Barbearia do Zé Ação",
    merchantCity: "Florianópolis",
    amountCents: 7550,
    txid: "COMANDA-142",
  });
  assert.ok(payload.includes("0114+5548991234567"));
  assert.ok(payload.includes("540575.50"));
  assert.ok(payload.includes("Barbearia do Ze Acao"));
  assert.ok(payload.includes("Florianopolis"));
  assert.ok(payload.includes("0510COMANDA142"));
  assert.equal(payload.slice(-4), crc16(payload.slice(0, -4)));
});

test("normaliza chaves", () => {
  assert.equal(normalizePixKey("cpf", "123.456.789-09"), "12345678909");
  assert.equal(normalizePixKey("email", " Pix@Loja.COM "), "pix@loja.com");
  assert.equal(normalizePixKey("phone", "+55 (11) 98765-4321"), "+5511987654321");
});
