import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/api/db/schema/auth";
import { id, timestamps, tz } from "@/api/db/schema/columns";
import { commissionStatus, commissionType, expenseCategory, expenseStatus } from "@/api/db/schema/enums";
import { orgId } from "@/api/db/schema/organizations";
import { orderItems } from "@/api/db/schema/sales";
import { staffMembers } from "@/api/db/schema/staff";

export const commissionPayouts = pgTable(
  "commission_payouts",
  {
    id: id(),
    organizationId: orgId(),
    staffMemberId: uuid()
      .notNull()
      .references(() => staffMembers.id, { onDelete: "restrict" }),
    periodStart: date({ mode: "string" }).notNull(),
    periodEnd: date({ mode: "string" }).notNull(),
    grossCents: integer().notNull(),
    advancesCents: integer().notNull().default(0),
    netCents: integer().notNull(),
    paymentMethod: text(),
    paidAt: tz().notNull().defaultNow(),
    paidBy: uuid().references(() => users.id, { onDelete: "set null" }),
    expenseId: uuid(),
    isDemo: boolean().notNull().default(false),
  },
  (t) => [index("commission_payouts_staff_idx").on(t.staffMemberId)],
);

export const commissionEntries = pgTable(
  "commission_entries",
  {
    id: id(),
    organizationId: orgId(),
    staffMemberId: uuid()
      .notNull()
      .references(() => staffMembers.id, { onDelete: "restrict" }),
    orderItemId: uuid().references(() => orderItems.id, { onDelete: "set null" }),
    orderId: uuid(),
    type: commissionType().notNull(),
    baseCents: integer().notNull(),
    percent: numeric({ precision: 5, scale: 2, mode: "number" }),
    amountCents: integer().notNull(),
    status: commissionStatus().notNull().default("pending"),
    payoutId: uuid().references(() => commissionPayouts.id, { onDelete: "set null" }),
    occurredAt: tz().notNull().defaultNow(),
    isDemo: boolean().notNull().default(false),
  },
  (t) => [index("commission_entries_staff_idx").on(t.organizationId, t.staffMemberId, t.status)],
);

export const staffAdvances = pgTable(
  "staff_advances",
  {
    id: id(),
    organizationId: orgId(),
    staffMemberId: uuid()
      .notNull()
      .references(() => staffMembers.id, { onDelete: "restrict" }),
    amountCents: integer().notNull(),
    date: date({ mode: "string" }).notNull(),
    note: text(),
    payoutId: uuid().references(() => commissionPayouts.id, { onDelete: "set null" }),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    isDemo: boolean().notNull().default(false),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("staff_advances_staff_idx").on(t.staffMemberId)],
);

export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    organizationId: orgId(),
    category: expenseCategory().notNull(),
    description: text().notNull(),
    supplier: text(),
    amountCents: integer().notNull(),
    dueDate: date({ mode: "string" }).notNull(),
    paidAt: tz(),
    status: expenseStatus().notNull().default("pending"),
    isRecurring: boolean().notNull().default(false),
    attachmentPath: text(),
    isDemo: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [index("expenses_org_due_idx").on(t.organizationId, t.dueDate)],
);
