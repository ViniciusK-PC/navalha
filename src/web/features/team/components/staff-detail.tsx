"use client";

import { ArrowLeft, Pencil, Power } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/web/components/common/confirm-dialog";
import { StatusBadge } from "@/web/components/common/status-badge";
import { initials } from "@/web/components/layout/user-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/web/components/ui/avatar";
import { Button } from "@/web/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/web/components/ui/tabs";
import { formatPhone } from "@/shared/format";
import type { DayHours } from "@/shared/schemas/hours";
import type { AccessInfo } from "@/api/modules/team/queries";
import { AccessBadge } from "@/web/features/team/components/access-badge";
import { StaffFormSheet, type StaffFormValues } from "@/web/features/team/components/staff-form-sheet";
import { AccessTab, HoursTab, ServicesTab, TimeOffTab } from "@/web/features/team/components/staff-tabs";
import { api } from "@/web/api/browser";

export function StaffDetail({
  staff,
  days,
  timeOff,
  services,
  links,
  access,
  canManage,
  isOwner,
  isSelf,
  hasFutureAppointments,
}: {
  staff: StaffFormValues & { isActive: boolean };
  days: DayHours[];
  timeOff: Parameters<typeof TimeOffTab>[0]["items"];
  services: Parameters<typeof ServicesTab>[0]["services"];
  links: Parameters<typeof ServicesTab>[0]["links"];
  access: AccessInfo;
  canManage: boolean;
  isOwner: boolean;
  isSelf: boolean;
  hasFutureAppointments: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [toggling, setToggling] = useState(false);

  return (
    <div className="grid gap-6">
      {!isSelf || canManage ? (
        <Link href="/app/equipe" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Equipe
        </Link>
      ) : null}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar className="size-16">
          {staff.photoUrl && <AvatarImage src={staff.photoUrl} alt="" />}
          <AvatarFallback className="text-lg font-semibold text-white" style={{ backgroundColor: staff.calendarColor }}>
            {initials(staff.fullName)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{staff.fullName}</h1>
            {!staff.isActive && <StatusBadge tone="danger">Inativo</StatusBadge>}
            <AccessBadge access={access} />
          </div>
          <p className="text-sm text-muted-foreground">
            {[staff.roleTitle ?? (staff.isBarber ? "Barbeiro" : "Equipe"), staff.phone && formatPhone(staff.phone), staff.email]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {staff.specialties.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {staff.specialties.map((s) => (
                <StatusBadge key={s} tone="gold">
                  {s}
                </StatusBadge>
              ))}
            </div>
          )}
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="size-4" /> Editar dados
            </Button>
            <Button variant="outline" onClick={() => setToggling(true)}>
              <Power className="size-4" /> {staff.isActive ? "Desativar" : "Reativar"}
            </Button>
          </div>
        )}
      </div>

      <Tabs defaultValue={staff.isBarber ? "jornada" : "acesso"}>
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          {staff.isBarber && <TabsTrigger value="jornada">Jornada</TabsTrigger>}
          {staff.isBarber && <TabsTrigger value="ausencias">Folgas e férias</TabsTrigger>}
          {staff.isBarber && <TabsTrigger value="servicos">Serviços</TabsTrigger>}
          {canManage && <TabsTrigger value="acesso">Acesso</TabsTrigger>}
        </TabsList>
        {staff.isBarber && (
          <>
            <TabsContent value="jornada" className="mt-4">
              <HoursTab staffMemberId={staff.id} days={days} canManage={canManage} />
            </TabsContent>
            <TabsContent value="ausencias" className="mt-4">
              <TimeOffTab staffMemberId={staff.id} items={timeOff} canManage={canManage} />
            </TabsContent>
            <TabsContent value="servicos" className="mt-4">
              <ServicesTab staffMemberId={staff.id} services={services} links={links} canManage={canManage} />
            </TabsContent>
          </>
        )}
        {canManage && (
          <TabsContent value="acesso" className="mt-4">
            <AccessTab
              staffMemberId={staff.id}
              access={access}
              defaultEmail={staff.email ?? ""}
              isBarber={staff.isBarber}
              canManage={canManage}
              isOwner={isOwner}
            />
          </TabsContent>
        )}
      </Tabs>

      {canManage && <StaffFormSheet open={editing} onOpenChange={setEditing} staff={staff} isOwner={isOwner} />}

      <ConfirmDialog
        open={toggling}
        onOpenChange={setToggling}
        title={staff.isActive ? `Desativar ${staff.fullName}?` : `Reativar ${staff.fullName}?`}
        description={
          staff.isActive
            ? hasFutureAppointments
              ? "Este profissional ainda tem agendamentos futuros. Reagende-os para outro barbeiro antes de desativar."
              : "Ele sai da agenda e da página de agendamento e perde o acesso ao sistema. Todo o histórico (atendimentos e comissões) é mantido."
            : "Ele volta a aparecer na agenda e recupera o acesso ao sistema, se tiver."
        }
        confirmLabel={staff.isActive ? "Desativar" : "Reativar"}
        destructive={staff.isActive}
        onConfirm={async () => {
          const r = await api.team.setStaffActive(staff.id, !staff.isActive);
          if (r.ok) toast.success(r.message);
          else {
            toast.error(r.error);
            return false;
          }
        }}
      />
    </div>
  );
}
