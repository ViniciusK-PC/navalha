import {
  boolean,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/api/db/schema/auth";
import { clients } from "@/api/db/schema/clients";
import { id, timestamps, tz } from "@/api/db/schema/columns";
import { messageChannel, messageStatus } from "@/api/db/schema/enums";
import { orgId } from "@/api/db/schema/organizations";
import { appointments } from "@/api/db/schema/scheduling";
import { staffMembers } from "@/api/db/schema/staff";

export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    organizationId: orgId(),
    appointmentId: uuid()
      .notNull()
      .references(() => appointments.id, { onDelete: "cascade" }),
    clientId: uuid().references(() => clients.id, { onDelete: "set null" }),
    staffMemberId: uuid().references(() => staffMembers.id, { onDelete: "set null" }),
    rating: smallint().notNull(),
    tags: text().array().notNull().default([]),
    comment: text(),
    isPublic: boolean().notNull().default(false),
    internalNote: text(),
    isDemo: boolean().notNull().default(false),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [uniqueIndex("reviews_appointment_unique").on(t.appointmentId)],
);

export const messageTemplates = pgTable(
  "message_templates",
  {
    id: id(),
    organizationId: orgId(),
    key: text().notNull(),
    name: text().notNull(),
    category: text().notNull(),
    channel: messageChannel().notNull().default("whatsapp"),
    body: text().notNull(),
    isDefault: boolean().notNull().default(false),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [index("message_templates_org_idx").on(t.organizationId)],
);

export const messageLogs = pgTable(
  "message_logs",
  {
    id: id(),
    organizationId: orgId(),
    channel: messageChannel().notNull().default("whatsapp"),
    templateId: uuid().references(() => messageTemplates.id, { onDelete: "set null" }),
    clientId: uuid().references(() => clients.id, { onDelete: "set null" }),
    toAddress: text().notNull(),
    body: text().notNull(),
    status: messageStatus().notNull().default("link_opened"),
    provider: text().notNull().default("wa_me"),
    externalId: text(),
    sentBy: uuid().references(() => users.id, { onDelete: "set null" }),
    isDemo: boolean().notNull().default(false),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("message_logs_org_idx").on(t.organizationId, t.createdAt)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    organizationId: orgId(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text().notNull(),
    title: text().notNull(),
    body: text(),
    link: text(),
    readAt: tz(),
    isDemo: boolean().notNull().default(false),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    organizationId: orgId(),
    actorId: uuid().references(() => users.id, { onDelete: "set null" }),
    entityType: text().notNull(),
    entityId: uuid(),
    action: text().notNull(),
    metadata: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("audit_logs_org_idx").on(t.organizationId, t.createdAt)],
);

export const featureInterest = pgTable("feature_interest", {
  id: id(),
  organizationId: orgId(),
  userId: uuid().references(() => users.id, { onDelete: "set null" }),
  feature: text().notNull(),
  ...timestamps,
});
