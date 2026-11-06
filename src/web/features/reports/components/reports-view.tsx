"use client";

import { ArrowDownRight, ArrowUpRight, Download } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BarsChart, DonutChart, LinesChart } from "@/web/components/charts/charts";
import { PageHeader } from "@/web/components/common/page-header";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { formatCurrency } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { Heatmap } from "@/web/features/dashboard/components/widgets";
import type { ColumnFormat, Report, ReportTable } from "@/shared/report-types";

function format(v: string | number | null, f: ColumnFormat = "text"): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string") return v;
  switch (f) {
    case "money":
      return formatCurrency(v);
    case "percent":
      return `${Math.round(v * 100)}%`;
    case "rating":
      return v.toFixed(1).replace(".", ",");
    case "days":
      return `${Math.round(v)} dias`;
    default:
      return v.toLocaleString("pt-BR");
  }
}

/** Valor para planilha: números com vírgula decimal, sem "R$". */
function csvValue(v: string | number | null, f: ColumnFormat = "text"): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return `"${v.replace(/"/g, '""')}"`;
  if (f === "money") return (v / 100).toFixed(2).replace(".", ",");
  if (f === "percent") return (v * 100).toFixed(1).replace(".", ",");
  if (f === "rating") return v.toFixed(2).replace(".", ",");
  return String(v);
}

function exportCsv(table: ReportTable, period: { from: string; to: string }) {
  const lines = [table.columns.map((c) => `"${c.label}"`).join(";"), ...table.rows.map((r) => table.columns.map((c) => csvValue(r[c.key], c.format)).join(";"))];
  const blob = new Blob([`﻿${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${table.file}_${period.from}_a_${period.to}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function ReportsView({
  tabs,
  active,
  report,
  period,
  periodPicker,
  title,
}: {
  tabs: { key: string; label: string }[];
  active: string;
  report: Report;
  period: { from: string; to: string };
  periodPicker: React.ReactNode;
  title: string;
}) {
  const params = useSearchParams();
  const hrefFor = (key: string) => {
    const q = new URLSearchParams(params.toString());
    q.set("aba", key);
    return `?${q.toString()}`;
  };

  return (
    <>
      <PageHeader title={title} description="Números do período com gráficos e exportação para planilha." />
      {tabs.length > 1 && (
        <nav className="mb-4 flex gap-1 overflow-x-auto rounded-[10px] bg-muted p-1 sm:w-fit" aria-label="Relatórios">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={hrefFor(t.key)}
              scroll={false}
              className={cn("whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground", t.key === active && "bg-card text-foreground shadow-sm")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      )}
      {periodPicker}

      {report.kpis.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {report.kpis.map((k) => (
            <Card key={k.label}>
              <CardContent className="grid gap-1 p-4">
                <p className="text-sm text-muted-foreground">{k.label}</p>
                <p className="text-2xl font-semibold tabular-nums">{k.value}</p>
                {k.delta !== undefined && k.delta !== null ? (
                  <p className={cn("flex items-center gap-1 text-xs", k.delta >= 0 ? "text-success" : "text-destructive")}>
                    {k.delta >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                    {Math.abs(k.delta * 100).toFixed(0)}% vs. período anterior
                  </p>
                ) : (
                  k.hint && <p className="text-xs text-muted-foreground">{k.hint}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        {report.charts.map((c) => (
          <Card key={c.title} className={cn(c.wide && "lg:col-span-2")}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{c.title}</CardTitle>
            </CardHeader>
            <CardContent>
              {c.type === "heatmap" ? (
                <Heatmap cells={c.cells} />
              ) : c.type === "donut" ? (
                <DonutChart data={c.data} money={c.money ?? true} />
              ) : c.data.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Sem dados no período.</p>
              ) : c.type === "lines" ? (
                <LinesChart data={c.data} xKey={c.xKey} series={c.series} money={c.money} />
              ) : (
                <BarsChart data={c.data} xKey={c.xKey} series={c.series} money={c.money} stacked={c.stacked} />
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4">
        {report.tables.map((t) => (
          <Card key={t.title} className="overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
              <CardTitle className="text-base">{t.title}</CardTitle>
              <Button size="sm" variant="outline" disabled={!t.rows.length} onClick={() => exportCsv(t, period)}>
                <Download className="size-4" /> Exportar CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {t.rows.length === 0 ? (
                <p className="px-6 pb-6 text-sm text-muted-foreground">Sem dados no período.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {t.columns.map((c, i) => (
                          <TableHead key={c.key} className={cn(i > 0 && c.format && c.format !== "text" && "text-right")}>
                            {c.label}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {t.rows.map((r, ri) => (
                        <TableRow key={ri}>
                          {t.columns.map((c, i) => (
                            <TableCell key={c.key} className={cn("whitespace-nowrap", i > 0 && c.format && c.format !== "text" && "text-right tabular-nums")}>
                              {format(r[c.key], c.format)}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      {report.note && <p className="mt-3 text-xs text-muted-foreground">{report.note}</p>}
    </>
  );
}
