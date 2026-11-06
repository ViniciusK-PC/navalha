import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { weekdayShortLabels } from "@/shared/i18n/pt-BR";
import { cn } from "@/web/lib/utils";

/** Cartão de indicador com comparação (seta para cima/baixo). */
export function KpiCard({
  label,
  value,
  hint,
  current,
  base,
  baseLabel,
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  current?: number;
  base?: number;
  baseLabel?: string;
  href?: string;
}) {
  const diff = current !== undefined && base !== undefined && base > 0 ? (current - base) / base : null;
  const body = (
    <Card className={cn("h-full", href && "transition-shadow hover:shadow-md")}>
      <CardContent className="grid gap-1 p-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        {diff !== null ? (
          <p className={cn("flex items-center gap-1 text-xs", diff >= 0 ? "text-success" : "text-destructive")}>
            {diff >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(diff * 100).toFixed(0)}% {baseLabel}
          </p>
        ) : (
          hint && <p className="text-xs text-muted-foreground">{hint}</p>
        )}
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Movimento por dia da semana × horário (quanto mais escuro, mais atendimentos). */
export function Heatmap({ cells }: { cells: { wd: number; hour: number; n: number }[] }) {
  const hours = Array.from({ length: 14 }, (_, i) => i + 8); // 8h às 21h
  const max = Math.max(1, ...cells.map((c) => c.n));
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0.5 text-[11px]">
        <thead>
          <tr>
            <th />
            {hours.map((h) => (
              <th key={h} className="font-normal text-muted-foreground">
                {h}h
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {order.map((wd) => (
            <tr key={wd}>
              <th className="pr-1 text-left font-normal text-muted-foreground">{weekdayShortLabels[wd]}</th>
              {hours.map((h) => {
                const n = cells.find((c) => c.wd === wd && c.hour === h)?.n ?? 0;
                return (
                  <td
                    key={h}
                    title={`${weekdayShortLabels[wd]} ${h}h: ${n} atendimento(s)`}
                    className="h-6 min-w-6 rounded-[4px]"
                    style={{ background: n ? `color-mix(in oklab, var(--primary) ${Math.round(15 + (n / max) * 85)}%, transparent)` : "var(--muted)" }}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
