"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ImagePlus, Loader2, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { PhoneInput } from "@/web/components/common/masked-inputs";
import { Card, CardContent } from "@/web/components/ui/card";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { useActionForm } from "@/web/hooks/use-action-form";
import { slugify } from "@/shared/validators";
import { businessStepSchema, UFS, type BusinessStepInput } from "@/shared/schemas/onboarding";
import type { WizardNav } from "@/web/features/onboarding/components/onboarding-wizard";
import { StepFooter } from "@/web/features/onboarding/components/step-footer";
import { api } from "@/web/api/browser";

export function BusinessStep({
  initial,
  nav,
}: {
  initial: BusinessStepInput & { logoUrl: string | null };
  nav: WizardNav;
}) {
  const { logoUrl: initialLogo, ...defaults } = initial;
  const form = useForm<BusinessStepInput>({ resolver: zodResolver(businessStepSchema), defaultValues: defaults });
  const { onSubmit, pending } = useActionForm(form, api.onboarding.saveBusinessStep, { onSuccess: nav.next });
  const errors = form.formState.errors;

  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  // Link público: acompanha o nome até a pessoa editar o link manualmente.
  const slugTouched = useRef(defaults.slug !== slugify(defaults.name));
  const name = form.watch("name");
  useEffect(() => {
    if (!slugTouched.current && name) form.setValue("slug", slugify(name), { shouldValidate: false });
  }, [name, form]);

  const slug = form.watch("slug");
  const [slugStatus, setSlugStatus] = useState<{ checking: boolean; available?: boolean; error?: string }>({
    checking: false,
  });
  useEffect(() => {
    if (!slug) return;
    setSlugStatus({ checking: true });
    const t = setTimeout(async () => {
      const r = await api.onboarding.checkSlug(slug);
      setSlugStatus({ checking: false, ...r });
    }, 400);
    return () => clearTimeout(t);
  }, [slug]);

  // CEP → endereço (ViaCEP). Se o serviço falhar, a pessoa preenche manualmente.
  const [cepLoading, setCepLoading] = useState(false);
  async function lookupCep(value: string) {
    const digits = value.replace(/\D/g, "");
    if (digits.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (data.erro) {
        form.setError("cep", { message: "CEP não encontrado. Preencha o endereço manualmente." });
        return;
      }
      form.clearErrors("cep");
      form.setValue("street", data.logradouro ?? "");
      form.setValue("district", data.bairro ?? "");
      form.setValue("city", data.localidade ?? "", { shouldValidate: true });
      if (UFS.includes(data.uf)) form.setValue("state", data.uf, { shouldValidate: true });
    } catch {
      toast.info("Não foi possível buscar o CEP agora. Preencha o endereço manualmente.");
    } finally {
      setCepLoading(false);
    }
  }

  const [logo, setLogo] = useState(initialLogo);
  const [uploading, startUpload] = useTransition();
  function onLogoSelected(file: File | undefined) {
    if (!file) return;
    const data = new FormData();
    data.append("file", file);
    startUpload(async () => {
      const r = await api.onboarding.uploadOrganizationLogo(data);
      if (r.ok) {
        setLogo(r.data.url);
        toast.success(r.message);
      } else toast.error(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <Card>
        <CardContent className="grid gap-5 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <label className="relative flex size-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[14px] border border-dashed bg-muted text-muted-foreground hover:border-primary">
              {uploading ? (
                <Loader2 className="size-5 animate-spin" />
              ) : logo ? (
                <Image src={logo} alt="Logo da barbearia" fill sizes="80px" className="object-cover" unoptimized />
              ) : (
                <ImagePlus className="size-6" />
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => onLogoSelected(e.target.files?.[0])}
              />
            </label>
            <div className="text-sm">
              <p className="font-medium">Logo (opcional)</p>
              <p className="text-muted-foreground">JPG, PNG ou WebP até 5 MB. Aparece na sua página de agendamento.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome da barbearia" htmlFor="name" error={errors.name?.message} required>
              <Input id="name" {...form.register("name")} />
            </Field>
            <Field label="WhatsApp da barbearia" htmlFor="whatsapp" error={errors.whatsapp?.message} required>
              <Controller
                control={form.control}
                name="whatsapp"
                render={({ field }) => <PhoneInput id="whatsapp" {...field} />}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-[160px_1fr_110px]">
            <Field
              label="CEP"
              htmlFor="cep"
              error={errors.cep?.message}
              hint={cepLoading ? "Buscando endereço…" : undefined}
            >
              <Input
                id="cep"
                inputMode="numeric"
                placeholder="00000-000"
                maxLength={9}
                {...form.register("cep", { onBlur: (e) => lookupCep(e.target.value) })}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "").slice(0, 8);
                  const masked = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
                  form.setValue("cep", masked);
                  if (d.length === 8) lookupCep(d);
                }}
              />
            </Field>
            <Field label="Rua" htmlFor="street" error={errors.street?.message}>
              <Input id="street" {...form.register("street")} />
            </Field>
            <Field label="Número" htmlFor="number" error={errors.number?.message}>
              <Input id="number" {...form.register("number")} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_120px]">
            <Field label="Bairro" htmlFor="district" error={errors.district?.message}>
              <Input id="district" {...form.register("district")} />
            </Field>
            <Field label="Cidade" htmlFor="city" error={errors.city?.message} required>
              <Input id="city" {...form.register("city")} />
            </Field>
            <Field label="UF" error={errors.state?.message} required>
              <Controller
                control={form.control}
                name="state"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full" aria-label="Estado">
                      <SelectValue placeholder="UF" />
                    </SelectTrigger>
                    <SelectContent>
                      {UFS.map((uf) => (
                        <SelectItem key={uf} value={uf}>
                          {uf}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>

          <Field
            label="Link da sua página de agendamento"
            htmlFor="slug"
            error={errors.slug?.message ?? (slugStatus.available === false ? slugStatus.error : undefined)}
            required
            hint={
              slugStatus.checking ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 className="size-3 animate-spin" /> Verificando…
                </span>
              ) : slugStatus.available ? (
                <span className="inline-flex items-center gap-1 text-success">
                  <Check className="size-3" /> Disponível
                </span>
              ) : undefined
            }
          >
            <div className="flex items-center rounded-md border bg-muted/50 focus-within:ring-[3px] focus-within:ring-ring/50">
              <span className="hidden truncate pl-3 text-sm text-muted-foreground sm:block">{origin}/b/</span>
              <Input
                id="slug"
                className="border-0 bg-transparent shadow-none focus-visible:ring-0"
                {...form.register("slug", {
                  onChange: () => {
                    slugTouched.current = true;
                  },
                })}
              />
              {slugStatus.available === false && <X className="mr-3 size-4 text-destructive" />}
            </div>
          </Field>
        </CardContent>
      </Card>
      <StepFooter nav={nav} pending={pending} showBack={false} />
    </form>
  );
}
