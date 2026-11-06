"use client";

import { Printer } from "lucide-react";
import { Button } from "@/web/components/ui/button";

export function PrintButton({ label = "Imprimir" }: { label?: string }) {
  return (
    <Button variant="outline" size="sm" onClick={() => window.print()}>
      <Printer className="size-4" /> {label}
    </Button>
  );
}
