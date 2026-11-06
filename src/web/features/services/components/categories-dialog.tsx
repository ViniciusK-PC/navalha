"use client";

import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { Button } from "@/web/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/web/components/ui/dialog";
import { Input } from "@/web/components/ui/input";
import { api } from "@/web/api/browser";

type Category = { id: string; name: string; count: number };

export function CategoriesDialog({ categories }: { categories: Category[] }) {
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const [pending, start] = useTransition();

  function save(input: { id?: string; name: string }, after: () => void) {
    if (!input.name.trim()) return toast.error("Informe o nome da categoria.");
    start(async () => {
      const r = await api.services.saveCategory(input);
      if (r.ok) {
        toast.success(r.message);
        after();
      } else toast.error(r.fieldErrors?.name ?? r.error);
    });
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Categorias</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Categorias de serviço</DialogTitle>
          <DialogDescription>Organizam os serviços na sua página de agendamento.</DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-[10px] border">
          {categories.length === 0 && <li className="p-3 text-sm text-muted-foreground">Nenhuma categoria ainda.</li>}
          {categories.map((c) => (
            <li key={c.id} className="flex items-center gap-2 p-2">
              {editing?.id === c.id ? (
                <>
                  <Input
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    className="h-9"
                    autoFocus
                    aria-label="Nome da categoria"
                  />
                  <Button size="icon-sm" disabled={pending} onClick={() => save(editing, () => setEditing(null))} aria-label="Salvar">
                    <Check className="size-4" />
                  </Button>
                  <Button size="icon-sm" variant="ghost" onClick={() => setEditing(null)} aria-label="Cancelar">
                    <X className="size-4" />
                  </Button>
                </>
              ) : (
                <>
                  <span className="flex-1 px-1 text-sm">{c.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {c.count} {c.count === 1 ? "serviço" : "serviços"}
                  </span>
                  <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ id: c.id, name: c.name })} aria-label={`Renomear ${c.name}`}>
                    <Pencil className="size-4" />
                  </Button>
                  <Button size="icon-sm" variant="ghost" onClick={() => setToDelete(c)} aria-label={`Excluir ${c.name}`}>
                    <Trash2 className="size-4" />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save({ name: newName }, () => setNewName(""));
          }}
        >
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nova categoria" aria-label="Nova categoria" />
          <Button type="submit" disabled={pending}>
            <Plus className="size-4" /> Adicionar
          </Button>
        </form>
        <ConfirmDialog
          open={!!toDelete}
          onOpenChange={(o) => !o && setToDelete(null)}
          title={`Excluir a categoria “${toDelete?.name}”?`}
          description={
            toDelete?.count
              ? `Os ${toDelete.count} serviços dela continuam cadastrados, só que sem categoria.`
              : "A categoria está vazia."
          }
          confirmLabel="Excluir categoria"
          destructive
          onConfirm={async () => {
            if (!toDelete) return;
            const r = await api.services.deleteCategory(toDelete.id);
            if (r.ok) toast.success(r.message);
            else toast.error(r.error);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
