"use client";

import { CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import Link from "next/link";
import Papa from "papaparse";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/web/components/ui/table";
import { normalizeWhatsapp } from "@/shared/validators";
import type { ImportResult } from "@/api/modules/clients/actions";
import type { ImportRow } from "@/shared/schemas/clients";
import { api } from "@/web/api/browser";

const FIELDS = [
  { key: "fullName", label: "Nome", required: true, guess: ["nome", "cliente", "name"] },
  { key: "phoneWhatsapp", label: "WhatsApp", required: true, guess: ["whats", "telefone", "celular", "fone", "phone"] },
  { key: "email", label: "E-mail", required: false, guess: ["email", "e-mail"] },
  { key: "birthDate", label: "Nascimento", required: false, guess: ["nasc", "aniver", "birth"] },
  { key: "notes", label: "Observações", required: false, guess: ["obs", "nota", "anota"] },
] as const;

type FieldKey = (typeof FIELDS)[number]["key"];

function downloadCsv(name: string, rows: string[][]) {
  const csv = "﻿" + rows.map((r) => r.map((c) => (/[";\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportClients() {
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<FieldKey, number | null>>({
    fullName: null,
    phoneWhatsapp: null,
    email: null,
    birthDate: null,
    notes: null,
  });
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [reading, setReading] = useState(false);
  const [importing, start] = useTransition();

  function load(h: string[], data: string[][]) {
    const clean = data.filter((r) => r.some((c) => String(c ?? "").trim()));
    setHeaders(h);
    setRows(clean.map((r) => r.map((c) => String(c ?? ""))));
    const lower = h.map((x) => x.toLowerCase());
    const guessed = Object.fromEntries(
      FIELDS.map((f) => [f.key, lower.findIndex((x) => f.guess.some((g) => x.includes(g)))]).map(([k, i]) => [k, (i as number) >= 0 ? i : null]),
    ) as Record<FieldKey, number | null>;
    setMapping(guessed);
    setResult(null);
  }

  async function onFile(file: File) {
    setFileName(file.name);
    setReading(true);
    try {
      if (/\.xlsx$/i.test(file.name)) {
        const { readSheet } = await import("read-excel-file/browser");
        const sheet = (await readSheet(file)) as unknown as unknown[][];
        const [h = [], ...data] = sheet.map((r) => r.map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : String(c ?? ""))));
        load(h, data);
      } else {
        const text = await file.text();
        const parsed = Papa.parse<string[]>(text.replace(/^﻿/, ""), { skipEmptyLines: true });
        const [h = [], ...data] = parsed.data;
        load(h, data);
      }
    } catch {
      toast.error("Não foi possível ler o arquivo. Envie um CSV ou XLSX.");
    } finally {
      setReading(false);
    }
  }

  const mapped: ImportRow[] = rows.map((r) => ({
    fullName: mapping.fullName !== null ? (r[mapping.fullName] ?? "") : "",
    phoneWhatsapp: mapping.phoneWhatsapp !== null ? (r[mapping.phoneWhatsapp] ?? "") : "",
    email: mapping.email !== null ? r[mapping.email] : undefined,
    birthDate: mapping.birthDate !== null ? r[mapping.birthDate] : undefined,
    notes: mapping.notes !== null ? r[mapping.notes] : undefined,
  }));
  const invalidPreview = mapped.filter((m) => m.fullName.trim().length < 2 || !normalizeWhatsapp(m.phoneWhatsapp)).length;
  const ready = mapping.fullName !== null && mapping.phoneWhatsapp !== null && rows.length > 0;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Envie sua planilha</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <p className="text-sm text-muted-foreground">
            Aceita CSV (separado por vírgula ou ponto e vírgula) e Excel (.xlsx). A primeira linha deve ter os nomes das
            colunas. Nome e WhatsApp são obrigatórios.
          </p>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover">
              {reading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Escolher arquivo
              <input
                type="file"
                accept=".csv,.xlsx,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void onFile(f);
                }}
              />
            </label>
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv("modelo-clientes-navalha.csv", [
                  ["Nome", "WhatsApp", "E-mail", "Nascimento", "Observações"],
                  ["Carlos Souza", "(11) 98765-4321", "carlos@email.com", "15/03/1990", "Prefere máquina 1"],
                ])
              }
            >
              <Download className="size-4" /> Baixar modelo
            </Button>
          </div>
          {fileName && (
            <p className="flex items-center gap-2 text-sm">
              <FileSpreadsheet className="size-4 text-accent-text" /> {fileName} · {rows.length} linhas
            </p>
          )}
        </CardContent>
      </Card>

      {headers.length > 0 && !result && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">2. Confira as colunas</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {FIELDS.map((f) => (
                <div key={f.key} className="grid gap-1.5">
                  <span className="text-sm font-medium">
                    {f.label}
                    {f.required && <span className="text-destructive">*</span>}
                  </span>
                  <Select
                    value={mapping[f.key] === null ? "__none" : String(mapping[f.key])}
                    onValueChange={(v) => setMapping((m) => ({ ...m, [f.key]: v === "__none" ? null : Number(v) }))}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">Não importar</SelectItem>
                      {headers.map((h, i) => (
                        <SelectItem key={i} value={String(i)}>
                          {h || `Coluna ${i + 1}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">3. Prévia</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {FIELDS.map((f) => (
                        <TableHead key={f.key}>{f.label}</TableHead>
                      ))}
                      <TableHead>Situação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mapped.slice(0, 8).map((m, i) => {
                      const ok = m.fullName.trim().length >= 2 && !!normalizeWhatsapp(m.phoneWhatsapp);
                      return (
                        <TableRow key={i}>
                          <TableCell>{m.fullName}</TableCell>
                          <TableCell>{m.phoneWhatsapp}</TableCell>
                          <TableCell>{m.email}</TableCell>
                          <TableCell>{m.birthDate}</TableCell>
                          <TableCell className="max-w-48 truncate">{m.notes}</TableCell>
                          <TableCell className={ok ? "text-success" : "text-destructive"}>{ok ? "OK" : "Verificar"}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <p className="text-sm text-muted-foreground">
                {rows.length} linhas no arquivo{invalidPreview > 0 && ` · ${invalidPreview} com nome ou WhatsApp inválido (serão ignoradas)`}.
              </p>
              <div className="flex justify-end">
                <Button
                  disabled={!ready || importing}
                  onClick={() =>
                    start(async () => {
                      const r = await api.clients.importClients(mapped);
                      if (r.ok) {
                        setResult(r.data);
                        toast.success(`${r.data.imported} clientes importados.`);
                      } else toast.error(r.error);
                    })
                  }
                >
                  {importing && <Loader2 className="size-4 animate-spin" />} Importar {rows.length} clientes
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {result && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <CheckCircle2 className="size-10 text-success" />
            <p className="text-lg font-semibold">
              {result.imported} {result.imported === 1 ? "cliente importado" : "clientes importados"}
              {result.errors.length > 0 && `, ${result.errors.length} com erro`}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {result.errors.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() =>
                    downloadCsv("erros-importacao.csv", [
                      ["Linha", "Nome", "Erro"],
                      ...result.errors.map((e) => [String(e.line), e.name, e.error]),
                    ])
                  }
                >
                  <Download className="size-4" /> Baixar relatório de erros
                </Button>
              )}
              <Button asChild>
                <Link href="/app/clientes">Ver clientes</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
