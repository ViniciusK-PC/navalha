"use client";

import { forwardRef } from "react";
import { Input } from "@/web/components/ui/input";

function maskPhone(value: string): string {
  let d = value.replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function maskMoney(value: string): string {
  const digits = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  const cents = Number(digits);
  return (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type InputProps = Omit<React.ComponentProps<typeof Input>, "onChange" | "value"> & {
  value?: string;
  onChange?: (value: string) => void;
};

/** WhatsApp com máscara (11) 98765-4321. */
export const PhoneInput = forwardRef<HTMLInputElement, InputProps>(function PhoneInput(
  { value = "", onChange, ...props },
  ref,
) {
  return (
    <Input
      ref={ref}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="(11) 98765-4321"
      value={maskPhone(value)}
      onChange={(e) => onChange?.(maskPhone(e.target.value))}
      {...props}
    />
  );
});

/** Valor em reais com máscara 1.234,56 (o valor do campo é o texto formatado). */
export const MoneyInput = forwardRef<HTMLInputElement, InputProps>(function MoneyInput(
  { value = "", onChange, ...props },
  ref,
) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
        R$
      </span>
      <Input
        ref={ref}
        inputMode="numeric"
        className="pl-9 tabular-nums"
        placeholder="0,00"
        value={value}
        onChange={(e) => onChange?.(maskMoney(e.target.value))}
        {...props}
      />
    </div>
  );
});
