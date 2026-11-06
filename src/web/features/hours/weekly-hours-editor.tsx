"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { Switch } from "@/web/components/ui/switch";
import { weekdayLabels } from "@/shared/i18n/pt-BR";
import { cn } from "@/web/lib/utils";
import type { DayHours } from "@/shared/schemas/hours";

/** Editor de horários da semana: aberto/fechado por dia e um ou mais intervalos (ex.: pausa para almoço). */
export function WeeklyHoursEditor({
  value,
  onChange,
  error,
}: {
  value: DayHours[];
  onChange: (value: DayHours[]) => void;
  error?: string;
}) {
  function updateDay(index: number, patch: Partial<DayHours>) {
    onChange(value.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  }

  return (
    <div className="grid gap-2">
      {value.map((day, i) => (
        <div
          key={day.weekday}
          className={cn(
            "flex flex-col gap-3 rounded-[10px] border bg-card p-3 sm:flex-row sm:items-start",
            !day.open && "bg-muted/50",
          )}
        >
          <label className="flex w-44 shrink-0 items-center gap-3 pt-1.5">
            <Switch
              checked={day.open}
              onCheckedChange={(open) => updateDay(i, { open })}
              aria-label={`${weekdayLabels[day.weekday]} aberto`}
            />
            <span className="text-sm font-medium">{weekdayLabels[day.weekday]}</span>
          </label>

          {day.open ? (
            <div className="grid flex-1 gap-2">
              {day.intervals.map((iv, j) => (
                <div key={j} className="flex items-center gap-2">
                  <Input
                    type="time"
                    value={iv.start}
                    onChange={(e) =>
                      updateDay(i, {
                        intervals: day.intervals.map((x, k) => (k === j ? { ...x, start: e.target.value } : x)),
                      })
                    }
                    className="w-28 tabular-nums"
                    aria-label="Início"
                  />
                  <span className="text-sm text-muted-foreground">até</span>
                  <Input
                    type="time"
                    value={iv.end}
                    onChange={(e) =>
                      updateDay(i, {
                        intervals: day.intervals.map((x, k) => (k === j ? { ...x, end: e.target.value } : x)),
                      })
                    }
                    className="w-28 tabular-nums"
                    aria-label="Fim"
                  />
                  {day.intervals.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => updateDay(i, { intervals: day.intervals.filter((_, k) => k !== j) })}
                      aria-label="Remover intervalo"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
              {day.intervals.length < 3 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-fit text-accent-text"
                  onClick={() => {
                    const last = day.intervals[day.intervals.length - 1];
                    updateDay(i, { intervals: [...day.intervals, { start: last?.end ?? "13:00", end: "18:00" }] });
                  }}
                >
                  <Plus className="size-4" /> Adicionar intervalo
                </Button>
              )}
            </div>
          ) : (
            <p className="pt-1.5 text-sm text-muted-foreground">Fechado</p>
          )}
        </div>
      ))}
      {error && (
        <p className="text-xs font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
