import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/api/db/schema/auth";
import { services } from "@/api/db/schema/catalog";
import { clients } from "@/api/db/schema/clients";
import { id, timestamps, tz } from "@/api/db/schema/columns";
import {
  actorType,
  appointmentSource,
  appointmentStatus,
  dayPeriod,
  queueStatus,
  waitlistStatus,
} from "@/api/db/schema/enums";
import { orgId } from "@/api/db/schema/organizations";
import { staffMembers } from "@/api/db/schema/staff";

// A restrição EXCLUDE (sem sobreposição por profissional) é criada em migração SQL própria.
export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    organizationId: orgId(),
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    staffMemberId: uuid()
      .notNull()
      .references(() => staffMembers.id, { onDelete: "restrict" }),
    startsAt: tz().notNull(),
    endsAt: tz().notNull(),
    status: appointmentStatus().notNull().default("scheduled"),
    source: appointmentSource().notNull().default("internal"),
    notes: text(),
    internalNotes: text(),
    cancelReason: text(),
    cancelledBy: actorType(),
    confirmedAt: tz(),
    reminderSentAt: tz(),
    manageTokenHash: text(),
    reviewTokenHash: text(),
    orderId: uuid(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    isDemo: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    index("appointments_org_start_idx").on(t.organizationId, t.startsAt),
    index("appointments_staff_start_idx").on(t.staffMemberId, t.startsAt),
    index("appointments_client_idx").on(t.clientId),
    uniqueIndex("appointments_manage_token_unique").on(t.manageTokenHash),
    uniqueIndex("appointments_review_token_unique").on(t.reviewTokenHash),
  ],
);

export const appointmentServices = pgTable(
  "appointment_services",
  {
    id: id(),
    appointmentId: uuid()
      .notNull()
      .references(() => appointments.id, { onDelete: "cascade" }),
    serviceId: uuid()
      .notNull()
      .references(() => services.id, { onDelete: "restrict" }),
    priceCents: integer().notNull(),
    durationMin: smallint().notNull(),
    sortOrder: smallint().notNull().default(0),
  },
  (t) => [index("appointment_services_appt_idx").on(t.appointmentId)],
);

export const appointmentEvents = pgTable(
  "appointment_events",
  {
    id: id(),
    organizationId: orgId(),
    appointmentId: uuid()
      .notNull()
      .references(() => appointments.id, { onDelete: "cascade" }),
    action: text().notNull(),
    fromStatus: appointmentStatus(),
    toStatus: appointmentStatus(),
    actorId: uuid().references(() => users.id, { onDelete: "set null" }),
    actorType: actorType().notNull().default("staff"),
    metadata: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("appointment_events_appt_idx").on(t.appointmentId)],
);

export const waitlistEntries = pgTable(
  "waitlist_entries",
  {
    id: id(),
    organizationId: orgId(),
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    period: dayPeriod().notNull().default("any"),
    serviceIds: uuid().array().notNull().default([]),
    preferredStaffId: uuid().references(() => staffMembers.id, { onDelete: "set null" }),
    status: waitlistStatus().notNull().default("waiting"),
    notes: text(),
    isDemo: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [index("waitlist_org_date_idx").on(t.organizationId, t.date)],
);

export const walkInQueue = pgTable(
  "walk_in_queue",
  {
    id: id(),
    organizationId: orgId(),
    clientId: uuid().references(() => clients.id, { onDelete: "set null" }),
    displayName: text().notNull(),
    serviceIds: uuid().array().notNull().default([]),
    preferredStaffId: uuid().references(() => staffMembers.id, { onDelete: "set null" }),
    position: integer().notNull(),
    status: queueStatus().notNull().default("waiting"),
    removeReason: text(),
    calledStaffId: uuid().references(() => staffMembers.id, { onDelete: "set null" }),
    appointmentId: uuid(),
    arrivedAt: tz().notNull().defaultNow(),
    calledAt: tz(),
    isDemo: boolean().notNull().default(false),
  },
  (t) => [index("walk_in_queue_org_idx").on(t.organizationId, t.status)],
);
