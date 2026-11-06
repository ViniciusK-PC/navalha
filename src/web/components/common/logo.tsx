import { Scissors } from "lucide-react";
import { cn } from "@/web/lib/utils";

export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="flex size-8 items-center justify-center rounded-[10px] bg-primary text-primary-foreground">
        <Scissors className="size-4" aria-hidden />
      </span>
      <span className={cn("font-display text-2xl leading-none", inverted ? "text-white" : "text-foreground")}>
        Navalha
      </span>
    </span>
  );
}
