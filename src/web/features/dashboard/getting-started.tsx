"use client";

import { CheckCircle2, ChevronRight, Circle, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Progress } from "@/web/components/ui/progress";
import { cn } from "@/web/lib/utils";

export type ChecklistItem = { label: string; href: string; done: boolean };

const STORAGE_KEY = "navalha:primeiros-passos-oculto";

export function GettingStarted({ items, orgId }: { items: ChecklistItem[]; orgId: string }) {
  const [hidden, setHidden] = useState(true);
  const key = `${STORAGE_KEY}:${orgId}`;

  useEffect(() => {
    try {
      setHidden(localStorage.getItem(key) === "1");
    } catch {
      setHidden(false);
    }
  }, [key]);

  const done = items.filter((i) => i.done).length;
  if (hidden || done === items.length) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-base">Primeiros passos</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {done} de {items.length} concluídos
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Ocultar primeiros passos"
          onClick={() => {
            try {
              localStorage.setItem(key, "1");
            } catch {}
            setHidden(true);
          }}
        >
          <X className="size-4" />
        </Button>
      </CardHeader>
      <CardContent className="grid gap-3">
        <Progress value={(done / items.length) * 100} className="h-1.5" />
        <ul className="grid gap-1">
          {items.map((item) => (
            <li key={item.label}>
              <Link
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-[10px] px-2 py-2 text-sm hover:bg-muted",
                  item.done && "text-muted-foreground line-through",
                )}
              >
                {item.done ? (
                  <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Concluído" />
                ) : (
                  <Circle className="size-5 shrink-0 text-muted-foreground" aria-label="Pendente" />
                )}
                <span className="flex-1">{item.label}</span>
                {!item.done && <ChevronRight className="size-4 text-muted-foreground" />}
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
