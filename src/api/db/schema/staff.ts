import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/api/db/schema/auth";
import { services } from "@/api/db/schema/catalog";
import { id, timestamps, tz } from "@/api/db/schema/columns";
import { timeOffReason } from "@/api/db/schema/enums";
import { orgId } from "@/api/db/schema/organizations";

// Profissionais da barbearia. Podem existir sem login (user_id nulo).
export const staffMembers = pgTable(
  "staff_members",
  {
    id: id(),
    organizationId: orgId(),
    userId: uuid().references(() => users.id, { onDelete: "set null" }),
    fullName: text().notNull(),
    nickname: text(),
    email: text(),
    phone: text(),
    roleTitle: text(),
    photoUrl: text(),
    bio: text(),
    specialties: text().array().notNull().default([]),
    calendarColor: text().notNull().default("#D4A64A"),
    commissionServicePercent: numeric({ precision: 5, scale: 2, mode: "number" }).notNull().default(50),
    commissionProductPercent: numeric({ precision: 5, scale: 2, mode: "number" }).notNull().default(10),
    subscriptionCommissionCents: integer(),
    acceptsOnlineBooking: boolean().notNull().default(true),
    isBarber: boolean().notNull().default(true),
    sortOrder: smallint().notNull().default(0),
    isActive: boolean().notNull().default(true),
    isDemo: boolean().notNull().default(false),
    deletedAt: tz(),
    ...timestamps,
  },
  (t) => [index("staff_members_org_idx").on(t.organizationId), index("staff_members_user_idx").on(t.userId)],
);

export const staffWorkingHours = pgTable(
  "staff_working_hours",
  {
    id: id(),
    organizationId: orgId(),
    staffMemberId: uuid()
      .notNull()
      .references(() => staffMembers.id, { onDelete: "cascade" }),
    weekday: smallint().notNull(),
    startTime: time().notNull(),
    endTime: time().notNull(),
  },
  (t) => [index("staff_working_hours_staff_idx").on(t.staffMemberId, t.weekday)],
);

export const staffTimeOff = pgTable(
  "staff_time_off",
  {
    id: id(),
    organizationId: orgId(),
    staffMemberId: uuid()
      .notNull()
      .references(() => staffMembers.id, { onDelete: "cascade" }),
    startsAt: tz().notNull(),
    endsAt: tz().notNull(),
    reason: timeOffReason().notNull().default("other"),
    note: text(),
    recursWeekly: boolean().notNull().default(false),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("staff_time_off_staff_idx").on(t.staffMemberId, t.startsAt)],
);

// Serviços que cada profissional realiza, com preço/duração opcionais por profissional.
export const staffServices = pgTable(
  "staff_services",
  {
    organizationId: orgId(),
    staffMemberId: uuid()
      .notNull()
      .references(() => staffMembers.id, { onDelete: "cascade" }),
    serviceId: uuid()
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
    priceCents: integer(),
    durationMin: smallint(),
  },
  (t) => [primaryKey({ columns: [t.staffMemberId, t.serviceId] })],
);
