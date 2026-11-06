import { and, eq, gt, isNull, notInArray, sql } from "drizzle-orm";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { audit } from "@/api/lib/audit";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb, type Tx } from "@/api/db";
import {
  appointments,
  invitations,
  memberships,
  openingHours,
  services,
  staffMembers,
  staffServices,
  staffTimeOff,
  staffWorkingHours,
} from "@/api/db/schema";
import { parseCurrencyToCents } from "@/shared/format";
import { zonedDateTime } from "@/shared/time";
import { saveUpload } from "@/api/lib/uploads";
import { getBaseUrl } from "@/api/lib/url";
import { normalizeWhatsapp } from "@/shared/validators";
import { weekToRows } from "@/shared/schemas/hours";
import { countActiveAdmins } from "@/api/modules/team/queries";
import {
  inviteSchema,
  staffSchema,
  staffServicesSchema,
  timeOffSchema,
  workingHoursSchema,
  type InviteInput,
  type StaffInput,
  type StaffServicesInput,
  type TimeOffInput,
  type WorkingHoursInput,
} from "@/shared/schemas/team";
import { createInvitation, createStaff, inviteUrl, sendInvitationEmail } from "@/api/modules/team/server";

async function manager() {
  return requireActionContext("team.manage");
}

async function ownStaff(orgId: string, staffMemberId: string) {
  const db = await getDb();
  const [staff] = await db
    .select()
    .from(staffMembers)
    .where(and(eq(staffMembers.id, staffMemberId), eq(staffMembers.organizationId, orgId), isNull(staffMembers.deletedAt)));
  if (!staff) throw new ActionError("Profissional não encontrado.");
  return staff;
}

export async function saveStaff(input: StaffInput): Promise<ActionResult<{ id: string; inviteLink?: string }>> {
  return runAction(async () => {
    const ctx = await manager();
    const data = parseInput(staffSchema, input);
    const orgId = ctx.organization.id;
    const db = await getDb();
    const baseUrl = await getBaseUrl();
    let token: string | undefined;

    const subscriptionCommissionCents = data.subscriptionCommission
      ? parseCurrencyToCents(data.subscriptionCommission)
      : null;
    const values = {
      fullName: data.fullName,
      nickname: data.nickname || null,
      email: data.email || null,
      phone: data.phone ? normalizeWhatsapp(data.phone) : null,
      roleTitle: data.roleTitle || null,
      isBarber: data.isBarber,
      calendarColor: data.calendarColor,
      commissionServicePercent: Number(data.commissionServicePercent),
      commissionProductPercent: Number(data.commissionProductPercent),
      subscriptionCommissionCents,
      acceptsOnlineBooking: data.isBarber && data.acceptsOnlineBooking,
      bio: data.bio || null,
      specialties: (data.specialties ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8),
      photoUrl: data.photoUrl,
    };

    const id = await db.transaction(async (tx) => {
      let staffId: string;
      if (data.id) {
        await ownStaffTx(tx, orgId, data.id);
        await tx.update(staffMembers).set(values).where(eq(staffMembers.id, data.id));
        staffId = data.id;
      } else {
        const created = await createStaff(tx, orgId, {
          ...values,
          commissionServicePercent: values.commissionServicePercent,
          commissionProductPercent: values.commissionProductPercent,
        });
        await tx.update(staffMembers).set(values).where(eq(staffMembers.id, created.id));
        staffId = created.id;

        if (data.sendInvite && data.email) {
          token = await createInvitation(tx, {
            organizationId: orgId,
            email: data.email,
            role: data.inviteRole ?? (data.isBarber ? "barber" : "receptionist"),
            staffMemberId: staffId,
            invitedBy: ctx.user.id,
          });
        }
      }
      await audit(tx, {
        organizationId: orgId,
        actorId: ctx.user.id,
        entityType: "staff",
        entityId: staffId,
        action: data.id ? "updated" : "created",
      });
      return staffId;
    });

    if (token && data.email) {
      await sendInvitationEmail({
        organizationName: ctx.organization.name,
        email: data.email,
        role: data.inviteRole ?? (data.isBarber ? "barber" : "receptionist"),
        token,
        baseUrl,
        inviterName: ctx.user.fullName,
      });
    }

    return { id, inviteLink: token ? inviteUrl(baseUrl, token) : undefined };
  }, input.id ? "Dados salvos." : input.sendInvite && input.email ? "Profissional cadastrado e convite enviado." : "Profissional cadastrado.");
}

async function ownStaffTx(tx: Tx, orgId: string, id: string) {
  const [staff] = await tx
    .select({ id: staffMembers.id })
    .from(staffMembers)
    .where(and(eq(staffMembers.id, id), eq(staffMembers.organizationId, orgId), isNull(staffMembers.deletedAt)));
  if (!staff) throw new ActionError("Profissional não encontrado.");
}

export async function uploadStaffPhoto(formData: FormData): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const ctx = await manager();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ActionError("Selecione uma imagem.");
    const url = await saveUpload(file, { folder: `barbearias/${ctx.organization.id}/equipe`, kind: "image" });
    return { url };
  }, "Foto enviada.");
}

export async function saveWorkingHours(input: WorkingHoursInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await manager();
    const data = parseInput(workingHoursSchema, input);
    const orgId = ctx.organization.id;
    await ownStaff(orgId, data.staffMemberId);
    const rows = weekToRows(data.days);
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx.delete(staffWorkingHours).where(eq(staffWorkingHours.staffMemberId, data.staffMemberId));
      if (rows.length) {
        await tx
          .insert(staffWorkingHours)
          .values(rows.map((r) => ({ ...r, organizationId: orgId, staffMemberId: data.staffMemberId })));
      }
      await audit(tx, {
        organizationId: orgId,
        actorId: ctx.user.id,
        entityType: "staff",
        entityId: data.staffMemberId,
        action: "working_hours_updated",
      });
    });
    return undefined;
  }, "Jornada salva.");
}

/** Devolve o horário da barbearia no formato do editor (para "Copiar horário da barbearia"). */
export async function getShopHours(): Promise<{ weekday: number; startTime: string; endTime: string }[]> {
  const ctx = await manager();
  const db = await getDb();
  return db
    .select({ weekday: openingHours.weekday, startTime: openingHours.startTime, endTime: openingHours.endTime })
    .from(openingHours)
    .where(eq(openingHours.organizationId, ctx.organization.id));
}

export async function addTimeOff(input: TimeOffInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await manager();
    const data = parseInput(timeOffSchema, input);
    const orgId = ctx.organization.id;
    await ownStaff(orgId, data.staffMemberId);
    const startsAt = zonedDateTime(data.startDate, data.allDay ? "00:00" : data.startTime || "00:00");
    const endsAt = zonedDateTime(data.endDate, data.allDay ? "23:59" : data.endTime || "23:59");

    const db = await getDb();
    const conflicts = await db
      .select({ id: appointments.id })
      .from(appointments)
      .where(
        and(
          eq(appointments.staffMemberId, data.staffMemberId),
          notInArray(appointments.status, ["cancelled", "no_show"]),
          sql`tstzrange(${appointments.startsAt}, ${appointments.endsAt}) && tstzrange(${startsAt.toISOString()}::timestamptz, ${endsAt.toISOString()}::timestamptz)`,
        ),
      );
    if (conflicts.length) {
      throw new ActionError(
        `Existem ${conflicts.length} agendamento(s) neste período. Reagende ou cancele antes de registrar a ausência.`,
      );
    }

    await db.insert(staffTimeOff).values({
      organizationId: orgId,
      staffMemberId: data.staffMemberId,
      startsAt,
      endsAt,
      reason: data.reason,
      note: data.note || null,
      createdBy: ctx.user.id,
    });
    return undefined;
  }, "Ausência registrada.");
}

export async function removeTimeOff(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await manager();
    const db = await getDb();
    const [removed] = await db
      .delete(staffTimeOff)
      .where(and(eq(staffTimeOff.id, id), eq(staffTimeOff.organizationId, ctx.organization.id)))
      .returning({ staffMemberId: staffTimeOff.staffMemberId });
    return undefined;
  }, "Ausência removida.");
}

export async function saveStaffServices(input: StaffServicesInput): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await manager();
    const data = parseInput(staffServicesSchema, input);
    const orgId = ctx.organization.id;
    await ownStaff(orgId, data.staffMemberId);
    const db = await getDb();
    await db.transaction(async (tx) => {
      const valid = new Set(
        (
          await tx
            .select({ id: services.id })
            .from(services)
            .where(and(eq(services.organizationId, orgId), isNull(services.deletedAt)))
        ).map((s) => s.id),
      );
      await tx.delete(staffServices).where(eq(staffServices.staffMemberId, data.staffMemberId));
      const enabled = data.services.filter((s) => s.enabled && valid.has(s.serviceId));
      if (enabled.length) {
        await tx.insert(staffServices).values(
          enabled.map((s) => ({
            organizationId: orgId,
            staffMemberId: data.staffMemberId,
            serviceId: s.serviceId,
            priceCents: s.price ? parseCurrencyToCents(s.price) || null : null,
            durationMin: s.durationMin === "" || s.durationMin === undefined ? null : s.durationMin,
          })),
        );
      }
    });
    return undefined;
  }, "Serviços do profissional salvos.");
}

export async function sendInvite(input: InviteInput): Promise<ActionResult<{ link: string }>> {
  return runAction(async () => {
    const ctx = await manager();
    const data = parseInput(inviteSchema, input);
    const orgId = ctx.organization.id;
    const staff = await ownStaff(orgId, data.staffMemberId);
    if (staff.userId) throw new ActionError("Este profissional já tem acesso ao sistema.");
    if (data.role === "admin" && !ctx.isOwner) {
      throw new ActionError("Somente o dono da barbearia pode convidar administradores.");
    }

    const db = await getDb();
    const baseUrl = await getBaseUrl();
    const token = await db.transaction(async (tx) => {
      await tx.update(staffMembers).set({ email: data.email }).where(eq(staffMembers.id, staff.id));
      const t = await createInvitation(tx, {
        organizationId: orgId,
        email: data.email,
        role: data.role,
        staffMemberId: staff.id,
        invitedBy: ctx.user.id,
      });
      await audit(tx, {
        organizationId: orgId,
        actorId: ctx.user.id,
        entityType: "invitation",
        entityId: staff.id,
        action: "sent",
        metadata: { email: data.email, role: data.role },
      });
      return t;
    });
    await sendInvitationEmail({
      organizationName: ctx.organization.name,
      email: data.email,
      role: data.role,
      token,
      baseUrl,
      inviterName: ctx.user.fullName,
    });
    return { link: inviteUrl(baseUrl, token) };
  }, "Convite enviado por e-mail.");
}

export async function revokeInvitation(invitationId: string): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await manager();
    const db = await getDb();
    await db
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(and(eq(invitations.id, invitationId), eq(invitations.organizationId, ctx.organization.id)));
    return undefined;
  }, "Convite cancelado.");
}

export async function changeMemberRole(
  staffMemberId: string,
  role: "admin" | "receptionist" | "barber",
): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await manager();
    const orgId = ctx.organization.id;
    const staff = await ownStaff(orgId, staffMemberId);
    if (!staff.userId) throw new ActionError("Este profissional ainda não tem acesso ao sistema.");
    const db = await getDb();
    const [member] = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, staff.userId)));
    if (!member) throw new ActionError("Acesso não encontrado.");
    if (member.isOwner) throw new ActionError("A função do dono da barbearia não pode ser alterada.");
    if (role === "admin" && !ctx.isOwner) throw new ActionError("Somente o dono pode tornar alguém administrador.");
    if (member.role === "admin" && role !== "admin" && (await countActiveAdmins(orgId)) <= 1) {
      throw new ActionError("A barbearia precisa de pelo menos um administrador.");
    }
    await db.transaction(async (tx) => {
      await tx.update(memberships).set({ role }).where(eq(memberships.id, member.id));
      await audit(tx, {
        organizationId: orgId,
        actorId: ctx.user.id,
        entityType: "membership",
        entityId: member.id,
        action: "role_changed",
        metadata: { from: member.role, to: role },
      });
    });
    return undefined;
  }, "Função alterada.");
}

export async function setStaffActive(staffMemberId: string, active: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await manager();
    const orgId = ctx.organization.id;
    const staff = await ownStaff(orgId, staffMemberId);
    const db = await getDb();

    if (!active) {
      if (staff.userId === ctx.user.id) throw new ActionError("Você não pode desativar a si mesmo.");
      const [future] = await db
        .select({ id: appointments.id })
        .from(appointments)
        .where(
          and(
            eq(appointments.staffMemberId, staff.id),
            gt(appointments.startsAt, new Date()),
            notInArray(appointments.status, ["cancelled", "no_show", "completed"]),
          ),
        )
        .limit(1);
      if (future) {
        throw new ActionError("Este profissional tem agendamentos futuros. Reagende-os para outro barbeiro antes de desativar.");
      }
    }

    await db.transaction(async (tx) => {
      if (staff.userId) {
        const [member] = await tx
          .select()
          .from(memberships)
          .where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, staff.userId)));
        if (member?.isOwner && !active) throw new ActionError("O dono da barbearia não pode ser desativado.");
        if (member) {
          await tx
            .update(memberships)
            .set({ status: active ? "active" : "disabled" })
            .where(eq(memberships.id, member.id));
        }
      }
      await tx
        .update(staffMembers)
        .set({ isActive: active, acceptsOnlineBooking: active ? staff.acceptsOnlineBooking : false })
        .where(eq(staffMembers.id, staff.id));
      await audit(tx, {
        organizationId: orgId,
        actorId: ctx.user.id,
        entityType: "staff",
        entityId: staff.id,
        action: active ? "reactivated" : "deactivated",
      });
    });
    return undefined;
  }, active ? "Profissional reativado." : "Profissional desativado. O histórico foi mantido.");
}
