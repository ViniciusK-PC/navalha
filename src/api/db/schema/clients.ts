import { sql } from "drizzle-orm";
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
import { id, timestamps, tz } from "@/api/db/schema/columns";
import { clientNoteType, clientSource, photoKind } from "@/api/db/schema/enums";
import { orgId } from "@/api/db/schema/organizations";
import { staffMembers } from "@/api/db/schema/staff";

export const clients = pgTable(
  "clients",
  {
    id: id(),
    organizationId: orgId(),
    userId: uuid().references(() => users.id, { onDelete: "set null" }),
    fullName: text().notNull(),
    phoneWhatsapp: text().notNull(), // E.164 sem "+", ex.: 5511987654321
    email: text(),
    birthDate: date({ mode: "string" }),
    cpf: text(),
    gender: text(),
    source: clientSource(),
    preferredStaffId: uuid().references(() => staffMembers.id, { onDelete: "set null" }),
    tags: text().array().notNull().default([]),
    notes: text(),
    marketingConsentAt: tz(),
    privacyConsentAt: tz(),
    onlineBookingBlocked: boolean().notNull().default(false),
    noShowCount: smallint().notNull().default(0),
    lastVisitAt: tz(),
    visitsCount: integer().notNull().default(0),
    totalSpentCents: integer().notNull().default(0),
    avgReturnDays: smallint(),
    searchText: text().notNull().default(""), // nome/telefone/e-mail sem acentos, minúsculo (mantido pela aplicação)
    mergedIntoId: uuid(),
    isDemo: boolean().notNull().default(false),
    deletedAt: tz(),
    ...timestamps,
  },
  (t) => [
    index("clients_org_idx").on(t.organizationId),
    uniqueIndex("clients_org_phone_unique")
      .on(t.organizationId, t.phoneWhatsapp)
      .where(sql`${t.deletedAt} is null`),
  ],
);

export const clientPreferences = pgTable("client_preferences", {
  clientId: uuid()
    .primaryKey()
    .references(() => clients.id, { onDelete: "cascade" }),
  organizationId: orgId(),
  hair: jsonb().$type<Record<string, string>>().notNull().default({}),
  beard: jsonb().$type<Record<string, string>>().notNull().default({}),
  sensitivities: text(),
  notes: text(),
  updatedBy: uuid().references(() => users.id, { onDelete: "set null" }),
  ...timestamps,
});

export const clientPhotos = pgTable(
  "client_photos",
  {
    id: id(),
    organizationId: orgId(),
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    appointmentId: uuid(),
    storagePath: text().notNull(),
    kind: photoKind().notNull().default("after"),
    caption: text(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("client_photos_client_idx").on(t.clientId)],
);

export const clientNotes = pgTable(
  "client_notes",
  {
    id: id(),
    organizationId: orgId(),
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    authorId: uuid().references(() => users.id, { onDelete: "set null" }),
    type: clientNoteType().notNull().default("note"),
    content: text().notNull(),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("client_notes_client_idx").on(t.clientId)],
);
