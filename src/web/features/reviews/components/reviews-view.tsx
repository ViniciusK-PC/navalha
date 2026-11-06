"use client";

import { MessageSquareText, Star } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { BarsChart } from "@/web/components/charts/charts";
import { EmptyState } from "@/web/components/common/empty-state";
import { useUrlFilters } from "@/web/components/common/filter-bar";
import { PageHeader } from "@/web/components/common/page-header";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Switch } from "@/web/components/ui/switch";
import { Textarea } from "@/web/components/ui/textarea";
import { formatDateTime } from "@/shared/format";
import { cn } from "@/web/lib/utils";
import { api } from "@/web/api/browser";

type Item = {
  id: string;
  rating: number;
  tags: string[];
  comment: string | null;
  isPublic: boolean;
  internalNote: string | null;
  createdAt: Date;
  clientName: string | null;
  staffName: string | null;
};

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex", className)} aria-label={`${value} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("size-4", n <= Math.round(value) ? "fill-primary text-primary" : "text-muted-foreground/40")} />
      ))}
    </span>
  );
}

export function ReviewsView({
  items,
  total,
  average,
  distribution,
  perStaff,
  tags,
  staff,
  canPublish,
  canNote,
  ownOnly,
  periodPicker,
}: {
  items: Item[];
  total: number;
  average: number | null;
  distribution: { label: string; value: number }[];
  perStaff: { name: string; average: number; count: number }[];
  tags: { tag: string; count: number }[];
  staff: { id: string; fullName: string }[];
  canPublish: boolean;
  canNote: boolean;
  ownOnly: boolean;
  periodPicker: React.ReactNode;
}) {
  const { params, set } = useUrlFilters();

  return (
    <>
      <PageHeader title={ownOnly ? "Minhas avaliações" : "Avaliações"} description="O que os clientes acharam do atendimento." />
      {periodPicker}
      <div className="mb-4 flex flex-wrap gap-2">
        {!ownOnly && (
          <Select value={params.get("barbeiro") ?? "__all"} onValueChange={(v) => set({ barbeiro: v === "__all" ? null : v })}>
            <SelectTrigger className="bg-card sm:w-52" aria-label="Barbeiro">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Todos os barbeiros</SelectItem>
              {staff.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select value={params.get("nota") ?? "__all"} onValueChange={(v) => set({ nota: v === "__all" ? null : v })}>
          <SelectTrigger className="bg-card sm:w-40" aria-label="Nota">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">Todas as notas</SelectItem>
            {[5, 4, 3, 2, 1].map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n} estrela{n > 1 ? "s" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nota média</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1">
            <p className="text-4xl font-semibold">{average ? average.toFixed(1).replace(".", ",") : "—"}</p>
            {average && <Stars value={average} />}
            <p className="text-sm text-muted-foreground">{total} avaliação(ões) no período</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Distribuição</CardTitle>
          </CardHeader>
          <CardContent>
            <BarsChart data={distribution} xKey="label" series={[{ key: "value", label: "Avaliações" }]} height={180} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{ownOnly ? "O que mais elogiam" : "Por barbeiro"}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            {!ownOnly &&
              perStaff.map((s) => (
                <div key={s.name} className="flex items-center justify-between gap-2">
                  <span>{s.name}</span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Star className="size-4 fill-primary text-primary" /> {s.average.toFixed(1).replace(".", ",")} ({s.count})
                  </span>
                </div>
              ))}
            {(ownOnly || perStaff.length === 0) && tags.length === 0 && <p className="text-muted-foreground">Sem dados no período.</p>}
            {ownOnly &&
              tags.map((t) => (
                <div key={t.tag} className="flex justify-between">
                  <span>{t.tag}</span>
                  <span className="text-muted-foreground">{t.count}</span>
                </div>
              ))}
          </CardContent>
        </Card>
      </div>

      {!ownOnly && tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {tags.map((t) => (
            <StatusBadge key={t.tag} tone="gold">
              {t.tag} · {t.count}
            </StatusBadge>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState icon={MessageSquareText} title="Nenhuma avaliação neste período" description="Depois de cada atendimento, o cliente recebe um link para avaliar." />
      ) : (
        <div className="grid gap-3">
          {items.map((r) => (
            <ReviewCard key={r.id} review={r} canPublish={canPublish} canNote={canNote} showStaff={!ownOnly} />
          ))}
        </div>
      )}
    </>
  );
}

function ReviewCard({ review, canPublish, canNote, showStaff }: { review: Item; canPublish: boolean; canNote: boolean; showStaff: boolean }) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(review.internalNote ?? "");
  const [pending, start] = useTransition();
  const low = review.rating <= 3;

  return (
    <Card className={cn(low && "border-destructive/40")}>
      <CardContent className="grid gap-2 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <Stars value={review.rating} />
            <p className="text-sm font-medium">
              {review.clientName ?? "Cliente"}
              {showStaff && review.staffName && <span className="font-normal text-muted-foreground"> · com {review.staffName}</span>}
            </p>
            <p className="text-xs text-muted-foreground">{formatDateTime(review.createdAt)}</p>
          </div>
          {canPublish && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Exibir na página de agendamento
              <Switch
                checked={review.isPublic}
                disabled={pending}
                onCheckedChange={(v) =>
                  start(async () => {
                    const r = await api.reviews.setReviewPublic(review.id, v);
                    if (r.ok) toast.success(r.message);
                    else toast.error(r.error);
                  })
                }
              />
            </label>
          )}
        </div>
        {review.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {review.tags.map((t) => (
              <StatusBadge key={t}>{t}</StatusBadge>
            ))}
          </div>
        )}
        {review.comment && <p className="text-sm">“{review.comment}”</p>}
        {canNote && (low || review.internalNote) && !editing && (
          <div className="rounded-[10px] bg-muted p-3 text-sm">
            <p className="text-xs font-medium text-muted-foreground">Tratativa</p>
            <p className="whitespace-pre-wrap">{review.internalNote || "Nenhuma tratativa registrada ainda."}</p>
            <Button size="sm" variant="link" className="h-auto p-0" onClick={() => setEditing(true)}>
              {review.internalNote ? "Editar" : "Registrar tratativa"}
            </Button>
          </div>
        )}
        {editing && (
          <div className="grid gap-2">
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: liguei para o cliente e agendei um retoque sem custo." />
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await api.reviews.saveReviewNote({ id: review.id, note });
                    if (r.ok) {
                      toast.success(r.message);
                      setEditing(false);
                    } else toast.error(r.error);
                  })
                }
              >
                Salvar
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
