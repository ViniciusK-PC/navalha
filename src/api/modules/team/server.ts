import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { Tx } from "@/api/db";
import {
  invitations,
  openingHours,
  services,
  staffMembers,
  staffServices,
  staffWorkingHours,
} from "@/api/db/schema";
import { generateToken, hashToken } from "@/api/lib/auth/crypto";
import { sendEmail } from "@/api/lib/email/send";
import { roleLabels } from "@/shared/i18n/pt-BR";
import type { Role } from "@/shared/permissions";

const INVITE_DAYS = 7;

type NewStaff = {
  fullName: string;
  nickname?: string | null;
  email?: string | null;
  phone?: string | null;
  roleTitle?: string | null;
  userId?: string | null;
  isBarber: boolean;
  calendarColor: string;
  commissionServicePercent?: number;
  commissionProductPercent?: number;
  acceptsOnlineBooking?: boolean;
};

/** Cria o profissional; se for barbeiro, copia o horário da barbearia e liga todos os serviços ativos. */
export async function createStaff(tx: Tx, organizationId: string, data: NewStaff) {
  const [last] = await tx
    .select({ sortOrder: staffMembers.sortOrder })
    .from(staffMembers)
    .where(eq(staffMembers.organizationId, organizationId))
    .orderBy(desc(staffMembers.sortOrder))
    .limit(1);

  const [staff] = await tx
    .insert(staffMembers)
    .values({
      organizationId,
      fullName: data.fullName,
      nickname: data.nickname || null,
      email: data.email || null,
      phone: data.phone || null,
      roleTitle: data.roleTitle || (data.isBarber ? "Barbeiro" : null),
      userId: data.userId ?? null,
      isBarber: data.isBarber,
      calendarColor: data.calendarColor,
      commissionServicePercent: data.commissionServicePercent ?? 50,
      commissionProductPercent: data.commissionProductPercent ?? 10,
      acceptsOnlineBooking: data.isBarber && (data.acceptsOnlineBooking ?? true),
      sortOrder: (last?.sortOrder ?? 0) + 1,
    })
    .returning();

  if (data.isBarber) {
    const hours = await tx.select().from(openingHours).where(eq(openingHours.organizationId, organizationId));
    if (hours.length) {
      await tx.insert(staffWorkingHours).values(
        hours.map((h) => ({
          organizationId,
          staffMemberId: staff.id,
          weekday: h.weekday,
          startTime: h.startTime,
          endTime: h.endTime,
        })),
      );
    }
    const activeServices = await tx
      .select({ id: services.id })
      .from(services)
      .where(and(eq(services.organizationId, organizationId), eq(services.isActive, true), isNull(services.deletedAt)));
    if (activeServices.length) {
      await tx
        .insert(staffServices)
        .values(activeServices.map((s) => ({ organizationId, staffMemberId: staff.id, serviceId: s.id })));
    }
  }

  return staff;
}

/** Gera um convite (invalida convites pendentes anteriores do mesmo e-mail). Retorna o token em texto. */
export async function createInvitation(
  tx: Tx,
  input: { organizationId: string; email: string; role: Exclude<Role, "client">; staffMemberId: string | null; invitedBy: string },
): Promise<string> {
  await tx
    .update(invitations)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(invitations.organizationId, input.organizationId),
        eq(invitations.email, input.email),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
      ),
    );

  const token = generateToken();
  await tx.insert(invitations).values({
    organizationId: input.organizationId,
    email: input.email,
    role: input.role,
    staffMemberId: input.staffMemberId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
    invitedBy: input.invitedBy,
  });
  return token;
}

/** Envia o e-mail do convite. Chame DEPOIS de concluir a transação (nunca dentro dela). */
export async function sendInvitationEmail(input: {
  organizationName: string;
  email: string;
  role: Role;
  token: string;
  baseUrl: string;
  inviterName: string;
}): Promise<void> {
  await sendEmail({
    to: input.email,
    subject: `Convite para a equipe da ${input.organizationName}`,
    template: "invitation",
    paragraphs: [
      "Olá!",
      `${input.inviterName} convidou você para fazer parte da equipe da ${input.organizationName} no Navalha como ${roleLabels[input.role]}.`,
      "Clique no botão abaixo para criar sua senha e acessar sua agenda.",
    ],
    action: { label: "Aceitar convite", url: inviteUrl(input.baseUrl, input.token) },
    footer: `O convite vale por ${INVITE_DAYS} dias.`,
  });
}

export function inviteUrl(baseUrl: string, token: string): string {
  return `${baseUrl}/convite/${token}`;
}
