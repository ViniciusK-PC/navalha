"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { Field } from "@/web/components/common/field";
import { ImageUpload } from "@/web/components/common/image-upload";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/web/components/ui/sheet";
import { Switch } from "@/web/components/ui/switch";
import { Textarea } from "@/web/components/ui/textarea";
import { useActionForm } from "@/web/hooks/use-action-form";
import { centsToInput } from "@/shared/format";
import type { ServiceRow } from "@/api/modules/services/queries";
import { serviceSchema, type ServiceInput } from "@/shared/schemas/services";
import { api } from "@/web/api/browser";

type Barber = { id: string; fullName: string; nickname: string | null; isActive: boolean };

function toForm(service: ServiceRow | null, barbers: Barber[], defaultCategoryId?: string): ServiceInput {
  const links = new Map(service?.staff.map((s) => [s.staffMemberId, s]) ?? []);
  return {
    id: service?.id,
    name: service?.name ?? "",
    categoryId: service?.categoryId ?? defaultCategoryId ?? "",
    description: service?.description ?? "",
    durationMin: service?.durationMin ?? 30,
    price: service ? centsToInput(service.priceCents) : "",
    priceFrom: service?.priceFrom ?? false,
    commissionPercent: service?.commissionPercent ?? "",
    onlineBooking: service?.onlineBooking ?? true,
    isActive: service?.isActive ?? true,
    imageUrl: service?.imageUrl ?? null,
    staff: barbers.map((b) => {
      const link = links.get(b.id);
      return {
        staffMemberId: b.id,
        enabled: service ? !!link : b.isActive,
        price: link?.priceCents ? centsToInput(link.priceCents) : "",
        durationMin: link?.durationMin ?? "",
      };
    }),
  };
}

export function ServiceFormSheet({
  open,
  onOpenChange,
  service,
  categories,
  barbers,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  service: ServiceRow | null;
  categories: { id: string; name: string }[];
  barbers: Barber[];
}) {
  const form = useForm<ServiceInput>({
    resolver: zodResolver(serviceSchema),
    defaultValues: toForm(service, barbers, categories[0]?.id),
  });
  const { fields } = useFieldArray({ control: form.control, name: "staff" });
  const { onSubmit, pending } = useActionForm(form, api.services.saveService, { onSuccess: () => onOpenChange(false) });
  const errors = form.formState.errors;
  const staffValues = form.watch("staff");

  useEffect(() => {
    if (open) form.reset(toForm(service, barbers, categories[0]?.id));
  }, [open, service, barbers, categories, form]);

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o && form.formState.isDirty && !window.confirm("Você tem alterações não salvas. Deseja sair mesmo assim?")) return;
        onOpenChange(o);
      }}
    >
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>{service ? "Editar serviço" : "Novo serviço"}</SheetTitle>
          <SheetDescription>As informações aparecem na sua página de agendamento.</SheetDescription>
        </SheetHeader>
        <form id="service-form" onSubmit={onSubmit} noValidate className="grid gap-5 p-4">
          <div className="flex items-center gap-4">
            <Controller
              control={form.control}
              name="imageUrl"
              render={({ field }) => (
                <ImageUpload value={field.value} onChange={field.onChange} upload={api.services.uploadServiceImage} label="Foto do serviço" />
              )}
            />
            <p className="text-sm text-muted-foreground">Foto opcional. JPG, PNG ou WebP até 5 MB.</p>
          </div>

          <Field label="Nome" htmlFor="name" error={errors.name?.message} required>
            <Input id="name" placeholder="Ex.: Corte degradê" {...form.register("name")} />
          </Field>

          <Field label="Categoria" error={errors.categoryId?.message}>
            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <Select value={field.value || "__none"} onValueChange={(v) => field.onChange(v === "__none" ? "" : v)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">Sem categoria</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>

          <Field label="Descrição" htmlFor="description" error={errors.description?.message} hint="Aparece para o cliente ao agendar.">
            <Textarea id="description" rows={2} {...form.register("description")} />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Duração (min)" htmlFor="durationMin" error={errors.durationMin?.message} required>
              <Input id="durationMin" type="number" min={5} step={5} inputMode="numeric" {...form.register("durationMin")} />
            </Field>
            <Field label="Preço" htmlFor="price" error={errors.price?.message} required>
              <Controller
                control={form.control}
                name="price"
                render={({ field }) => <MoneyInput id="price" {...field} />}
              />
            </Field>
          </div>

          <div className="grid gap-3 rounded-[10px] border p-3">
            <ToggleRow
              label="Preço “a partir de”"
              hint="Mostra “a partir de R$ …” quando o valor final pode variar."
              control={
                <Controller
                  control={form.control}
                  name="priceFrom"
                  render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                />
              }
            />
            <ToggleRow
              label="Disponível para agendamento online"
              control={
                <Controller
                  control={form.control}
                  name="onlineBooking"
                  render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                />
              }
            />
            <ToggleRow
              label="Serviço ativo"
              control={
                <Controller
                  control={form.control}
                  name="isActive"
                  render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                />
              }
            />
          </div>

          <Field
            label="Comissão deste serviço (%)"
            htmlFor="commissionPercent"
            error={errors.commissionPercent?.message}
            hint="Deixe em branco para usar a comissão padrão de cada barbeiro."
            className="max-w-[240px]"
          >
            <Input id="commissionPercent" type="number" min={0} max={100} step="0.5" {...form.register("commissionPercent")} />
          </Field>

          <div className="grid gap-2">
            <p className="text-sm font-medium">Quem realiza</p>
            {fields.length === 0 ? (
              <p className="text-sm text-muted-foreground">Cadastre barbeiros em Equipe para escolher quem realiza.</p>
            ) : (
              <div className="divide-y rounded-[10px] border">
                {fields.map((f, i) => {
                  const barber = barbers.find((b) => b.id === f.staffMemberId);
                  const enabled = staffValues?.[i]?.enabled;
                  return (
                    <div key={f.id} className="grid gap-2 p-3">
                      <label className="flex items-center gap-3 text-sm">
                        <Controller
                          control={form.control}
                          name={`staff.${i}.enabled`}
                          render={({ field }) => (
                            <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
                          )}
                        />
                        <span className="flex-1">
                          {barber?.nickname || barber?.fullName}
                          {barber && !barber.isActive && <span className="text-muted-foreground"> (inativo)</span>}
                        </span>
                      </label>
                      {enabled && (
                        <div className="grid grid-cols-2 gap-2 pl-7">
                          <Controller
                            control={form.control}
                            name={`staff.${i}.price`}
                            render={({ field }) => (
                              <MoneyInput aria-label="Preço próprio" placeholder="Preço padrão" {...field} value={field.value ?? ""} />
                            )}
                          />
                          <Input
                            type="number"
                            min={5}
                            step={5}
                            placeholder="Duração padrão"
                            aria-label="Duração própria (min)"
                            {...form.register(`staff.${i}.durationMin`)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Preço e duração próprios são opcionais (ex.: o barbeiro master cobra mais).
            </p>
          </div>
        </form>
        <SheetFooter className="sticky bottom-0 flex-row justify-end border-t bg-background">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <SubmitButton form="service-form" loading={pending}>
            {service ? "Salvar alterações" : "Cadastrar serviço"}
          </SubmitButton>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function ToggleRow({ label, hint, control }: { label: string; hint?: string; control: React.ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      {control}
    </label>
  );
}
