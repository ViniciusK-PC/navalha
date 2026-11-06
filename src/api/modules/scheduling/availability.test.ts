// node --test src/features/scheduling/availability.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { computeSlots, zoned } from "./availability.ts";

const DATE = "2030-03-12"; // terça-feira
const base = {
  date: DATE,
  openingHours: [{ weekday: 2, startTime: "09:00", endTime: "20:00" }],
  closed: false,
  slotIntervalMin: 30,
  bufferMin: 0,
  earliest: 0,
};

test("respeita jornada, almoço e duração", () => {
  const slots = computeSlots({
    ...base,
    staff: [
      {
        staffMemberId: "a",
        workingHours: [
          { weekday: 2, startTime: "09:00", endTime: "12:00" },
          { weekday: 2, startTime: "13:00", endTime: "18:00" },
        ],
        durationMin: 60,
        busy: [],
      },
    ],
  });
  const times = slots.map((s) => s.time);
  assert.ok(times.includes("09:00"));
  assert.ok(times.includes("11:00"));
  assert.ok(!times.includes("11:30"), "não cabe 1h antes do almoço");
  assert.ok(!times.includes("12:00"));
  assert.ok(times.includes("17:00"));
  assert.ok(!times.includes("17:30"));
});

test("bloqueia horários ocupados e aplica o intervalo entre atendimentos", () => {
  const busy = [{ start: zoned(DATE, 10 * 60), end: zoned(DATE, 11 * 60) }];
  const slots = computeSlots({
    ...base,
    bufferMin: 15,
    staff: [{ staffMemberId: "a", workingHours: base.openingHours, durationMin: 30, busy }],
  });
  const times = slots.map((s) => s.time);
  assert.ok(times.includes("09:00"));
  assert.ok(!times.includes("09:30"), "09:30–10:00 encosta no buffer de 15 min");
  assert.ok(!times.includes("10:30"));
  assert.ok(!times.includes("11:00"), "11:00 ainda está no buffer");
  assert.ok(times.includes("11:30"));
});

test("dia fechado e sem jornada não têm horários", () => {
  assert.equal(computeSlots({ ...base, closed: true, staff: [] }).length, 0);
  const wednesdayOnly = computeSlots({
    ...base,
    staff: [{ staffMemberId: "a", workingHours: [{ weekday: 3, startTime: "09:00", endTime: "18:00" }], durationMin: 30, busy: [] }],
  });
  assert.equal(wednesdayOnly.length, 0);
});

test("antecedência mínima remove horários do passado", () => {
  const slots = computeSlots({
    ...base,
    earliest: zoned(DATE, 15 * 60),
    staff: [{ staffMemberId: "a", workingHours: base.openingHours, durationMin: 30, busy: [] }],
  });
  assert.equal(slots[0].time, "15:00");
});

test("une profissionais no mesmo horário", () => {
  const slots = computeSlots({
    ...base,
    staff: [
      { staffMemberId: "a", workingHours: base.openingHours, durationMin: 30, busy: [] },
      { staffMemberId: "b", workingHours: base.openingHours, durationMin: 30, busy: [{ start: zoned(DATE, 9 * 60), end: zoned(DATE, 10 * 60) }] },
    ],
  });
  assert.deepEqual(slots.find((s) => s.time === "09:00")?.staffIds, ["a"]);
  assert.deepEqual(slots.find((s) => s.time === "10:00")?.staffIds, ["a", "b"]);
});

test("fim do dia (24:00) vira meia-noite do dia seguinte", () => {
  assert.equal(zoned(DATE, 24 * 60), zoned("2030-03-13", 0));
  assert.ok(Number.isFinite(zoned(DATE, 24 * 60)));
});
