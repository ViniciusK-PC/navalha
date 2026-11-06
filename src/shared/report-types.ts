// Formato único de relatório: o servidor monta, a tela só desenha (e exporta o CSV).

export type ColumnFormat = "text" | "money" | "int" | "percent" | "rating" | "days";
export type ReportColumn = { key: string; label: string; format?: ColumnFormat };
export type ReportTable = { title: string; columns: ReportColumn[]; rows: Record<string, string | number | null>[]; file: string };
export type ReportKpi = { label: string; value: string; hint?: string; delta?: number | null };
export type ReportChart =
  | { type: "bars" | "lines"; title: string; data: Record<string, string | number>[]; xKey: string; series: { key: string; label: string }[]; money?: boolean; stacked?: boolean; wide?: boolean }
  | { type: "donut"; title: string; data: { label: string; value: number }[]; money?: boolean; wide?: boolean }
  | { type: "heatmap"; title: string; cells: { wd: number; hour: number; n: number }[]; wide?: boolean };
export type Report = { kpis: ReportKpi[]; charts: ReportChart[]; tables: ReportTable[]; note?: string };

export const REPORT_TABS = [
  { key: "faturamento", label: "Faturamento" },
  { key: "agenda", label: "Agenda" },
  { key: "clientes", label: "Clientes" },
  { key: "equipe", label: "Equipe" },
  { key: "produtos", label: "Produtos" },
  { key: "clube", label: "Clube" },
] as const;
export type ReportTab = (typeof REPORT_TABS)[number]["key"];

/** Abas que cada perfil pode ver: administração tudo; recepção agenda/clientes/produtos; barbeiro só os próprios números. */
export function allowedReportTabs(access: { full: boolean; operational: boolean }): ReportTab[] {
  if (access.full) return REPORT_TABS.map((t) => t.key);
  return access.operational ? ["agenda", "clientes", "produtos"] : ["equipe", "agenda"];
}
