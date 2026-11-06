"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { ImageUpload } from "@/web/components/common/image-upload";
import { MoneyInput, PhoneInput } from "@/web/components/common/masked-inputs";
import { SubmitButton } from "@/web/components/common/submit-button";
import { Button } from "@/web/components/ui/button";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Input } from "@/web/components/ui/input";
import { Label } from "@/web/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/web/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/web/components/ui/sheet";
import { Switch } from "@/web/components/ui/switch";
import { Textarea } from "@/web/components/ui/textarea";
import { useActionForm } from "@/web/hooks/use-action-form";
import { centsToInput, formatPhone } from "@/shared/format";
import { roleLabels } from "@/shared/i18n/pt-BR";
import { cn } from "@/web/lib/utils";
import { STAFF_COLORS } from "@/shared/organization-defaults";
import { staffSchema, type StaffInput } from "@/shared/schemas/team";
import { api } from "@/web/api/browser";

export type StaffFormValues = {
  id: string;
  fullName: string;
  nickname: string | null;
  email: string | null;
  phone: string | null;
  roleTitle: string | null;
  isBarber: boolean;
  calendarColor: string;
  commissionServicePercent: number;
  commissionProductPercent: number;
  subscriptionCommissionCents: number | null;
  acceptsOnlineBooking: boolean;
  bio: string | null;
  specialties: string[];
  photoUrl: string | null;
};

function toForm(staff: StaffFormValues | null, nextColor: string): StaffInput {
  return {
    id: staff?.id,
    fullName: staff?.fullName ?? "",
    nickname: staff?.nickname ?? "",
    email: staff?.email ?? "",
    phone: staff?.phone ? formatPhone(staff.phone) : "",
    roleTitle: staff?.roleTitle ?? "",
    isBarber: staff?.isBarber ?? true,
    calendarColor: staff?.calendarColor ?? nextColor,
    commissionServicePercent: staff?.commissionServicePercent ?? 50,
    commissionProductPercent: staff?.commissionProductPercent ?? 10,
    subscriptionCommission: staff?.subscriptionCommissionCents ? centsToInput(staff.subscriptionCommissionCents) : "",
    acceptsOnlineBooking: staff?.acceptsOnlineBooking ?? true,
    bio: staff?.bio ?? "",
    specialties: staff?.specialties.join(", ") ?? "",
    photoUrl: staff?.photoUrl ?? null,
    sendInvite: true,
    inviteRole: "barber",
  };
}

export function StaffFormSheet({
  open,
  onOpenChange,
  staff,
  nextColor = STAFF_COLORS[1],
  isOwner,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: StaffFormValues | null;
  nextColor?: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const form = useForm<StaffInput>({ resolver: zodResolver(staffSchema), defaultValues: toForm(staff, nextColor) });
  const { onSubmit, pending } = useActionForm(form, api.team.saveStaff, {
    onSuccess: (data) => {
      if (data.inviteLink) setInviteLink(data.inviteLink);
      else onOpenChange(false);
      if (!staff) router.push(`/app/equipe/${data.id}`);
    },
  });
  const errors = form.formState.errors;
  const isBarber = form.watch("isBarber");
  const email = form.watch("email");
  const sendInviteChecked = form.watch("sendInvite");

  useEffect(() => {
    if (open) {
      form.reset(toForm(staff, nextColor));
      setInviteLink(null);
    }
  }, [open, staff, nextColor, form]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>{staff ? "Editar dados" : "Adicionar membro da equipe"}</SheetTitle>
          <SheetDescription>
            {staff ? "Dados pessoais, comissão e como aparece na página de agendamento." : "Cadastre quem trabalha na barbearia."}
          </SheetDescription>
        </SheetHeader>

        {inviteLink ? (
          <InviteSent link={inviteLink} onClose={() => onOpenChange(false)} />
        ) : (
          <>
            <form id="staff-form" onSubmit={onSubmit} noValidate className="grid gap-5 p-4">
              <div className="flex items-center gap-4">
                <Controller
                  control={form.control}
                  name="photoUrl"
                  render={({ field }) => (
                    <ImageUpload value={field.value} onChange={field.onChange} upload={api.team.uploadStaffPhoto} shape="circle" label="Foto" />
                  )}
                />
                <p className="text-sm text-muted-foreground">Foto opcional. Aparece na página de agendamento.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nome completo" htmlFor="fullName" error={errors.fullName?.message} required>
                  <Input id="fullName" {...form.register("fullName")} />
                </Field>
                <Field label="Apelido" htmlFor="nickname" error={errors.nickname?.message} hint="Como os clientes chamam.">
                  <Input id="nickname" {...form.register("nickname")} />
                </Field>
                <Field label="E-mail" htmlFor="email" error={errors.email?.message}>
                  <Input id="email" type="email" inputMode="email" {...form.register("email")} />
                </Field>
                <Field label="WhatsApp" htmlFor="phone" error={errors.phone?.message}>
                  <Controller control={form.control} name="phone" render={({ field }) => <PhoneInput id="phone" {...field} />} />
                </Field>
              </div>

              <div className="grid gap-2">
                <p className="text-sm font-medium">Atende clientes?</p>
                <Controller
                  control={form.control}
                  name="isBarber"
                  render={({ field }) => (
                    <RadioGroup
                      value={field.value ? "yes" : "no"}
                      onValueChange={(v) => field.onChange(v === "yes")}
                      className="grid gap-2 sm:grid-cols-2"
                    >
                      {[
                        { value: "yes", label: "Sim, é barbeiro", hint: "Tem agenda e comissão" },
                        { value: "no", label: "Não atende", hint: "Recepção ou gestão" },
                      ].map((o) => (
                        <Label
                          key={o.value}
                          htmlFor={`barber-${o.value}`}
                          className="flex cursor-pointer items-start gap-3 rounded-[10px] border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary-soft"
                        >
                          <RadioGroupItem id={`barber-${o.value}`} value={o.value} className="mt-0.5" />
                          <span>
                            <span className="block text-sm font-medium">{o.label}</span>
                            <span className="block text-xs text-muted-foreground">{o.hint}</span>
                          </span>
                        </Label>
                      ))}
                    </RadioGroup>
                  )}
                />
              </div>

              <Field label="Cargo" htmlFor="roleTitle" error={errors.roleTitle?.message} hint="Ex.: Barbeiro master, Recepcionista.">
                <Input id="roleTitle" {...form.register("roleTitle")} />
              </Field>

              {isBarber && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Comissão serviços (%)" htmlFor="cs" error={errors.commissionServicePercent?.message}>
                      <Input id="cs" type="number" min={0} max={100} step="0.5" {...form.register("commissionServicePercent")} />
                    </Field>
                    <Field label="Comissão produtos (%)" htmlFor="cp" error={errors.commissionProductPercent?.message}>
                      <Input id="cp" type="number" min={0} max={100} step="0.5" {...form.register("commissionProductPercent")} />
                    </Field>
                    <Field label="Por assinante (R$)" htmlFor="sc" hint="Vazio = padrão da barbearia.">
                      <Controller
                        control={form.control}
                        name="subscriptionCommission"
                        render={({ field }) => <MoneyInput id="sc" {...field} value={field.value ?? ""} />}
                      />
                    </Field>
                  </div>

                  <div className="grid gap-2">
                    <p className="text-sm font-medium">Cor na agenda</p>
                    <Controller
                      control={form.control}
                      name="calendarColor"
                      render={({ field }) => (
                        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor na agenda">
                          {STAFF_COLORS.map((color) => (
                            <button
                              key={color}
                              type="button"
                              role="radio"
                              aria-checked={field.value.toUpperCase() === color}
                              aria-label={`Cor ${color}`}
                              onClick={() => field.onChange(color)}
                              className={cn(
                                "flex size-8 items-center justify-center rounded-full ring-offset-2 ring-offset-background",
                                field.value.toUpperCase() === color && "ring-2 ring-foreground",
                              )}
                              style={{ backgroundColor: color }}
                            >
                              {field.value.toUpperCase() === color && <Check className="size-4 text-white" />}
                            </button>
                          ))}
                        </div>
                      )}
                    />
                  </div>

                  <label className="flex items-center justify-between gap-4 rounded-[10px] border p-3">
                    <span>
                      <span className="block text-sm">Aceita agendamento online</span>
                      <span className="block text-xs text-muted-foreground">Aparece para os clientes na página de agendamento.</span>
                    </span>
                    <Controller
                      control={form.control}
                      name="acceptsOnlineBooking"
                      render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                    />
                  </label>

                  <Field label="Especialidades" htmlFor="specialties" hint="Separe por vírgulas. Ex.: degradê, barba, platinado.">
                    <Input id="specialties" {...form.register("specialties")} />
                  </Field>
                  <Field label="Sobre" htmlFor="bio" error={errors.bio?.message}>
                    <Textarea id="bio" rows={2} {...form.register("bio")} />
                  </Field>
                </>
              )}

              {!staff && (
                <div className="grid gap-3 rounded-[10px] border p-3">
                  <label className="flex items-start gap-3 text-sm">
                    <Controller
                      control={form.control}
                      name="sendInvite"
                      render={({ field }) => (
                        <Checkbox checked={!!field.value} onCheckedChange={(v) => field.onChange(v === true)} className="mt-0.5" disabled={!email} />
                      )}
                    />
                    <span>
                      Enviar convite de acesso por e-mail
                      <span className="block text-xs text-muted-foreground">
                        {email ? "Ele cria a própria senha e acessa a agenda dele." : "Preencha o e-mail para convidar."}
                      </span>
                    </span>
                  </label>
                  {email && sendInviteChecked && (
                    <Field label="Acesso como">
                      <Controller
                        control={form.control}
                        name="inviteRole"
                        render={({ field }) => (
                          <Select value={field.value} onValueChange={field.onChange}>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="barber">{roleLabels.barber}</SelectItem>
                              <SelectItem value="receptionist">{roleLabels.receptionist}</SelectItem>
                              {isOwner && <SelectItem value="admin">{roleLabels.admin}</SelectItem>}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </Field>
                  )}
                </div>
              )}
            </form>
            <SheetFooter className="sticky bottom-0 flex-row justify-end border-t bg-background">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <SubmitButton form="staff-form" loading={pending}>
                {staff ? "Salvar" : "Adicionar"}
              </SubmitButton>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function InviteSent({ link, onClose }: { link: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Olá! Este é o seu convite para acessar a agenda da barbearia no Navalha: ${link}`)}`;
  return (
    <div className="grid gap-4 p-4">
      <p className="text-sm">
        Convite enviado por e-mail. Você também pode mandar o link direto — ele vale por 7 dias:
      </p>
      <div className="flex gap-2">
        <Input readOnly value={link} aria-label="Link do convite" onFocus={(e) => e.currentTarget.select()} />
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
            toast.success("Link copiado.");
          }}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />} Copiar
        </Button>
      </div>
      <Button asChild variant="outline">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer">
          Enviar convite pelo WhatsApp
        </a>
      </Button>
      <Button onClick={onClose}>Concluir</Button>
    </div>
  );
}
