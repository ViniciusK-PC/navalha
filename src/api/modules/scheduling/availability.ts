// Cálculo de horários livres. Funções puras (sem banco) para poder testar isoladamente.
// Importações relativas de propósito: este arquivo roda também direto no Node (testes).
import { fromZonedTime } from "date-fns-tz";

const TZ = "America/Sao_Paulo";

export type WeeklyRow = { weekday: number; startTime: string; endTime: string };
export type Busy = { start: number; end: number }; // epoch ms

export type StaffInput = {
  staffMemberId: string;
  workingHours: WeeklyRow[];
  durationMin: number; // duração total dos serviços escolhidos para este profissional
  busy: Busy[]; // agendamentos e ausências que tocam o dia
};

export type AvailabilityParams = {
  date: string; // yyyy-MM-dd (horário de Brasília)
  openingHours: WeeklyRow[];
  closed: boolean; // feriado/data fechada
  slotIntervalMin: number;
  bufferMin: number;
  earliest: number; // epoch ms (agora + antecedência mínima)
  staff: StaffInput[];
};

export type Slot = { time: string; startsAt: number; staffIds: string[] };

export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function minutesToTime(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** Data + minutos do dia (em Brasília) → epoch ms. Aceita 1440 ("24:00") e além, virando o dia. */
export function zoned(date: string, minutes: number): number {
  const days = Math.floor(minutes / 1440);
  const rest = minutes - days * 1440;
  const day = days ? new Date(new Date(`${date}T12:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10) : date;
  return fromZonedTime(`${day}T${minutesToTime(rest)}:00`, TZ).getTime();
}

function intersect(a: [number, number][], b: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [as, ae] of a) {
    for (const [bs, be] of b) {
      const s = Math.max(as, bs);
      const e = Math.min(ae, be);
      if (e > s) out.push([s, e]);
    }
  }
  return out.sort((x, y) => x[0] - y[0]);
}

function rowsFor(rows: WeeklyRow[], weekday: number): [number, number][] {
  return rows
    .filter((r) => r.weekday === weekday)
    .map((r) => [toMinutes(r.startTime), toMinutes(r.endTime)] as [number, number]);
}

/** Horários de início possíveis no dia, com os profissionais livres em cada um. */
export function computeSlots(p: AvailabilityParams): Slot[] {
  if (p.closed) return [];
  const weekday = weekdayOf(p.date);
  const open = rowsFor(p.openingHours, weekday);
  if (!open.length) return [];

  const step = Math.max(5, p.slotIntervalMin);
  const buffer = p.bufferMin * 60_000;
  const byTime = new Map<number, string[]>();

  for (const staff of p.staff) {
    const windows = intersect(open, rowsFor(staff.workingHours, weekday));
    const busy = staff.busy.map((b) => ({ start: b.start - buffer, end: b.end + buffer }));
    for (const [ws, we] of windows) {
      for (let m = Math.ceil(ws / step) * step; m + staff.durationMin <= we; m += step) {
        const start = zoned(p.date, m);
        const end = start + staff.durationMin * 60_000;
        if (start < p.earliest) continue;
        if (busy.some((b) => start < b.end && end > b.start)) continue;
        const list = byTime.get(m) ?? [];
        list.push(staff.staffMemberId);
        byTime.set(m, list);
      }
    }
  }

  return [...byTime.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([m, staffIds]) => ({ time: minutesToTime(m), startsAt: zoned(p.date, m), staffIds }));
}

/** Agrupa os horários em Manhã / Tarde / Noite. */
export function groupByPeriod(slots: Slot[]): { label: string; slots: Slot[] }[] {
  const groups = [
    { label: "Manhã", slots: slots.filter((s) => s.time < "12:00") },
    { label: "Tarde", slots: slots.filter((s) => s.time >= "12:00" && s.time < "18:00") },
    { label: "Noite", slots: slots.filter((s) => s.time >= "18:00") },
  ];
  return groups.filter((g) => g.slots.length > 0);
}
