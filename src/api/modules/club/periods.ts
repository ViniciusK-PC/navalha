// Ciclos mensais do clube (datas yyyy-MM-dd). Funções puras: rodam também nos testes.

export function addDaysISO(date: string, days: number): string {
  return new Date(new Date(`${date}T12:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** Soma meses mantendo o dia (31/01 + 1 mês = 28 ou 29/02). */
export function addMonthsISO(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const day = Math.min(d, lastDayOfMonth(year, month));
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Fim do ciclo que começa em `start` (um mês menos um dia). */
export function periodEndFor(start: string): string {
  return addDaysISO(addMonthsISO(start, 1), -1);
}

/** Vencimento: o dia escolhido no mês do início do ciclo; se já passou do início, vence no próprio início. */
export function dueDateFor(periodStart: string, dueDay: number): string {
  const [y, m] = periodStart.split("-").map(Number);
  const day = Math.min(Math.max(1, dueDay), lastDayOfMonth(y, m - 1));
  const due = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return due < periodStart ? periodStart : due;
}

/** Situação da assinatura a partir das cobranças pendentes. */
export function statusFromCharges(
  pendingDueDates: string[],
  today: string,
  toleranceDays: number,
): "active" | "past_due" | "suspended" {
  if (pendingDueDates.some((d) => addDaysISO(d, toleranceDays) < today)) return "suspended";
  if (pendingDueDates.some((d) => d < today)) return "past_due";
  return "active";
}
