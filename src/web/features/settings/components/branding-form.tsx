"use client";

import { RotateCcw, Scissors } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ImageUpload } from "@/web/components/common/image-upload";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { readableTextOn } from "@/shared/color";
import { cn } from "@/web/lib/utils";
import { api } from "@/web/api/browser";

const DEFAULT = "#D4A64A";
const PRESETS = ["#D4A64A", "#18181B", "#0F766E", "#1D4ED8", "#B91C1C", "#7C3AED", "#C2410C", "#15803D", "#DB2777", "#F5F5F4"];

export function BrandingForm({ initial }: { initial: { name: string; logoUrl: string | null; coverUrl: string | null; accentColor: string | null } }) {
  const [logo, setLogo] = useState(initial.logoUrl);
  const [cover, setCover] = useState(initial.coverUrl);
  const [color, setColor] = useState(initial.accentColor ?? DEFAULT);
  const [pending, start] = useTransition();
  const text = readableTextOn(color);

  function save(extra: { removeLogo?: boolean; removeCover?: boolean } = {}, nextColor = color) {
    start(async () => {
      const r = await api.settings.saveBranding({ accentColor: nextColor === DEFAULT ? "" : nextColor, ...extra });
      if (r.ok) toast.success(r.message);
      else toast.error(r.error);
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identidade visual</CardTitle>
          <CardDescription>Logo, capa e cor de destaque da sua página de agendamento e do portal do cliente.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="flex flex-wrap items-center gap-4">
            <ImageUpload value={logo} onChange={setLogo} upload={api.onboarding.uploadOrganizationLogo} label="Logo" />
            <div className="text-sm">
              <p className="font-medium">Logo</p>
              <p className="text-muted-foreground">Quadrado, JPG/PNG/WebP até 5 MB.</p>
              {logo && (
                <Button
                  variant="link"
                  className="h-auto p-0 text-destructive"
                  onClick={() => {
                    setLogo(null);
                    save({ removeLogo: true });
                  }}
                >
                  Remover logo
                </Button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <ImageUpload value={cover} onChange={setCover} upload={api.settings.uploadCover} label="Foto de capa" className="h-20 w-36" />
            <div className="text-sm">
              <p className="font-medium">Foto de capa</p>
              <p className="text-muted-foreground">Horizontal, aparece no topo da página de agendamento.</p>
              {cover && (
                <Button
                  variant="link"
                  className="h-auto p-0 text-destructive"
                  onClick={() => {
                    setCover(null);
                    save({ removeCover: true });
                  }}
                >
                  Remover capa
                </Button>
              )}
            </div>
          </div>
          <div className="grid gap-2">
            <p className="text-sm font-medium">Cor de destaque</p>
            <div className="flex flex-wrap items-center gap-2">
              {PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Cor ${c}`}
                  onClick={() => setColor(c)}
                  className={cn("size-8 rounded-full border-2 border-transparent ring-offset-2 ring-offset-background", color.toLowerCase() === c.toLowerCase() && "ring-2 ring-foreground")}
                  style={{ background: c }}
                />
              ))}
              <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-14 cursor-pointer p-1" aria-label="Escolher outra cor" />
              <Input value={color} onChange={(e) => /^#[0-9a-fA-F]{0,6}$/.test(e.target.value) && setColor(e.target.value)} className="h-8 w-28 font-mono" aria-label="Código da cor" />
            </div>
            {text !== "#ffffff" && <p className="text-xs text-muted-foreground">Cor clara: os textos sobre ela ficam escuros automaticamente para continuar legíveis.</p>}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setColor(DEFAULT);
                save({}, DEFAULT);
              }}
            >
              <RotateCcw className="size-4" /> Restaurar padrão
            </Button>
            <SubmitButton type="button" loading={pending} disabled={!/^#[0-9a-fA-F]{6}$/.test(color)} onClick={() => save()}>
              Salvar cor
            </SubmitButton>
          </div>
        </CardContent>
      </Card>

      <div className="grid content-start gap-3">
        <p className="text-sm font-medium text-muted-foreground">Prévia da página de agendamento</p>
        <div className="overflow-hidden rounded-[18px] border bg-card shadow-sm">
          <div className="h-24 bg-muted bg-cover bg-center" style={cover ? { backgroundImage: `url(${cover})` } : { background: `linear-gradient(135deg, ${color}, #18181b)` }} />
          <div className="-mt-8 grid gap-3 p-4">
            <div className="flex items-end gap-3">
              <div className="flex size-16 items-center justify-center overflow-hidden rounded-[14px] border-4 border-card bg-muted">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt="" className="size-full object-cover" />
                ) : (
                  <Scissors className="size-6 text-muted-foreground" />
                )}
              </div>
              <p className="pb-1 font-semibold">{initial.name}</p>
            </div>
            <div className="rounded-[10px] border p-3 text-sm">
              <p className="font-medium">Corte masculino</p>
              <p className="text-muted-foreground">40 min · R$ 45,00</p>
            </div>
            <div className="flex gap-2">
              {["09:00", "09:15", "09:30"].map((h, i) => (
                <span key={h} className="rounded-full border px-3 py-1 text-sm" style={i === 1 ? { background: color, color: text, borderColor: color } : undefined}>
                  {h}
                </span>
              ))}
            </div>
            <span className="rounded-[10px] py-2 text-center text-sm font-medium" style={{ background: color, color: text }}>
              Confirmar agendamento
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
