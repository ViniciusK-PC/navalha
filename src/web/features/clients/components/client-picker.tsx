"use client";

import { Loader2, Search, UserPlus } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { PhoneInput } from "@/web/components/common/masked-inputs";
import { Button } from "@/web/components/ui/button";
import { Input } from "@/web/components/ui/input";
import { formatPhone } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { api } from "@/web/api/browser";

export type PickedClient = { id: string; fullName: string; phoneWhatsapp?: string | null; noShowCount?: number };

/** Busca de cliente com cadastro rápido (nome + WhatsApp). */
export function ClientPicker({
  value,
  onChange,
  allowCreate = true,
  excludeId,
  autoFocus,
}: {
  value: PickedClient | null;
  onChange: (client: PickedClient | null) => void;
  allowCreate?: boolean;
  excludeId?: string;
  autoFocus?: boolean;
}) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<PickedClient[]>([]);
  const [searching, startSearch] = useTransition();
  const [creating, setCreating] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [saving, startSave] = useTransition();

  useEffect(() => {
    if (term.trim().length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => startSearch(async () => setResults(await api.clients.searchClients(term))), 250);
    return () => clearTimeout(t);
  }, [term]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-[10px] border bg-primary-soft/40 px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{value.fullName}</p>
          {value.phoneWhatsapp && <p className="text-xs text-muted-foreground">{formatPhone(value.phoneWhatsapp)}</p>}
          {!!value.noShowCount && value.noShowCount >= 2 && (
            <p className="text-xs text-warning">{value.noShowCount} faltas anteriores</p>
          )}
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
          Trocar
        </Button>
      </div>
    );
  }

  if (creating) {
    return (
      <div className="grid gap-2 rounded-[10px] border p-3">
        <p className="text-sm font-medium">Novo cliente</p>
        <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Nome" aria-label="Nome do novo cliente" />
        <PhoneInput value={newPhone} onChange={setNewPhone} aria-label="WhatsApp do novo cliente" />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setCreating(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={() =>
              startSave(async () => {
                const r = await api.clients.quickCreateClient({ fullName: term, phoneWhatsapp: newPhone });
                if (r.ok) {
                  onChange({ id: r.data.id, fullName: r.data.fullName });
                  setCreating(false);
                  setTerm("");
                  setNewPhone("");
                } else toast.error(r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error);
              })
            }
          >
            {saving && <Loader2 className="size-4 animate-spin" />} Cadastrar
          </Button>
        </div>
      </div>
    );
  }

  const visible = results.filter((r) => r.id !== excludeId);
  return (
    <div className="grid gap-1">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Buscar cliente por nome ou WhatsApp"
          className="pl-9"
          autoFocus={autoFocus}
          aria-label="Buscar cliente"
        />
        {searching && <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      {(visible.length > 0 || (term.trim().length >= 2 && !searching)) && (
        <ul className="max-h-56 overflow-y-auto rounded-[10px] border bg-popover p-1">
          {visible.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onChange(c)}
                className={cn("flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted")}
              >
                <span className="truncate">{c.fullName}</span>
                {c.phoneWhatsapp && <span className="text-xs text-muted-foreground tabular-nums">{formatPhone(c.phoneWhatsapp)}</span>}
              </button>
            </li>
          ))}
          {visible.length === 0 && <li className="px-2 py-2 text-sm text-muted-foreground">Nenhum cliente encontrado.</li>}
          {allowCreate && (
            <li>
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-medium text-accent-text hover:bg-muted"
              >
                <UserPlus className="size-4" /> Cadastrar “{term.trim() || "novo cliente"}”
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
