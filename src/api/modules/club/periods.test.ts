// node --test src/features/club/periods.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonthsISO, dueDateFor, periodEndFor, statusFromCharges } from "./periods.ts";

test("ciclo mensal respeita fim de mês", () => {
  assert.equal(addMonthsISO("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonthsISO("2026-12-15", 1), "2027-01-15");
  assert.equal(periodEndFor("2026-03-10"), "2026-04-09");
  assert.equal(periodEndFor("2026-01-31"), "2026-02-27");
});

test("vencimento no dia escolhido do mês", () => {
  assert.equal(dueDateFor("2026-03-01", 10), "2026-03-10");
  assert.equal(dueDateFor("2026-03-15", 10), "2026-03-15", "dia 10 já passou: vence no início do ciclo");
  assert.equal(dueDateFor("2026-02-01", 31), "2026-02-28");
});

test("situação pelas cobranças pendentes", () => {
  assert.equal(statusFromCharges([], "2026-03-20", 5), "active");
  assert.equal(statusFromCharges(["2026-03-20"], "2026-03-20", 5), "active");
  assert.equal(statusFromCharges(["2026-03-18"], "2026-03-20", 5), "past_due");
  assert.equal(statusFromCharges(["2026-03-10"], "2026-03-20", 5), "suspended");
});
