// Períodos prontos (datas yyyy-MM-dd no horário de Brasília).

function today(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function shift(date: string, days: number): string {
  return new Date(new Date(`${date}T12:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function lastDay(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export type PresetKey = "hoje" | "semana" | "quinzena" | "mes" | "mes-passado" | "3-meses" | "ano";

export const presetLabels: Record<PresetKey, string> = {
  hoje: "Hoje",
  semana: "Esta semana",
  quinzena: "Quinzena atual",
  mes: "Este mês",
  "mes-passado": "Mês passado",
  "3-meses": "Últimos 3 meses",
  ano: "Este ano",
};

export function presetRange(key: PresetKey, base = today()): { from: string; to: string } {
  const [y, m, d] = base.split("-").map(Number);
  const mm = String(m).padStart(2, "0");
  switch (key) {
    case "hoje":
      return { from: base, to: base };
    case "semana": {
      const wd = new Date(`${base}T12:00:00Z`).getUTCDay();
      return { from: shift(base, wd === 0 ? -6 : 1 - wd), to: base };
    }
    case "quinzena":
      return d <= 15 ? { from: `${y}-${mm}-01`, to: `${y}-${mm}-15` } : { from: `${y}-${mm}-16`, to: `${y}-${mm}-${lastDay(y, m)}` };
    case "mes":
      return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${lastDay(y, m)}` };
    case "mes-passado": {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      const pmm = String(pm).padStart(2, "0");
      return { from: `${py}-${pmm}-01`, to: `${py}-${pmm}-${lastDay(py, pm)}` };
    }
    case "3-meses":
      return { from: shift(base, -89), to: base };
    case "ano":
      return { from: `${y}-01-01`, to: base };
  }
}

/** Período a partir de ?de=&ate= ou de um atalho (padrão: este mês). */
export function periodFromParams(params: { de?: string; ate?: string; periodo?: string }, fallback: PresetKey = "mes") {
  const valid = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (valid(params.de) && valid(params.ate)) return { from: params.de!, to: params.ate! };
  const key = (params.periodo as PresetKey) in presetLabels ? (params.periodo as PresetKey) : fallback;
  return presetRange(key);
}
