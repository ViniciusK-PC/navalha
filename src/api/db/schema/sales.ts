import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/api/db/schema/auth";
import { paymentMethods, products, services } from "@/api/db/schema/catalog";
import { clients } from "@/api/db/schema/clients";
import { id, timestamps, tz } from "@/api/db/schema/columns";
import { cashMovementType, cashSessionStatus, orderItemType, orderStatus } from "@/api/db/schema/enums";
import { orgId } from "@/api/db/schema/organizations";
import { appointments } from "@/api/db/schema/scheduling";
import { staffMembers } from "@/api/db/schema/staff";

export const cashSessions = pgTable(
  "cash_sessions",
  {
    id: id(),
    organizationId: orgId(),
    openedAt: tz().notNull().defaultNow(),
    openedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    openingAmountCents: integer().notNull().default(0),
    closedAt: tz(),
    closedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    expected: jsonb().$type<Record<string, number>>(),
    counted: jsonb().$type<Record<string, number>>(),
    differenceCents: integer(),
    notes: text(),
    status: cashSessionStatus().notNull().default("open"),
    isDemo: boolean().notNull().default(false),
  },
  (t) => [index("cash_sessions_org_idx").on(t.organizationId, t.status)],
);

export const cashMovements = pgTable("cash_movements", {
  id: id(),
  organizationId: orgId(),
  cashSessionId: uuid()
    .notNull()
    .references(() => cashSessions.id, { onDelete: "cascade" }),
  type: cashMovementType().notNull(),
  amountCents: integer().notNull(),
  reason: text().notNull(),
  createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
  createdAt: tz().notNull().defaultNow(),
});

export const orders = pgTable(
  "orders",
  {
    id: id(),
    organizationId: orgId(),
    number: integer().notNull(),
    clientId: uuid().references(() => clients.id, { onDelete: "set null" }),
    appointmentId: uuid().references(() => appointments.id, { onDelete: "set null" }),
    status: orderStatus().notNull().default("open"),
    subtotalCents: integer().notNull().default(0),
    discountCents: integer().notNull().default(0),
    discountReason: text(),
    tipCents: integer().notNull().default(0),
    tipStaffId: uuid().references(() => staffMembers.id, { onDelete: "set null" }),
    totalCents: integer().notNull().default(0),
    cashSessionId: uuid().references(() => cashSessions.id, { onDelete: "set null" }),
    openedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    closedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    closedAt: tz(),
    cancelReason: text(),
    notes: text(),
    isDemo: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    unique("orders_org_number_unique").on(t.organizationId, t.number),
    index("orders_org_status_idx").on(t.organizationId, t.status),
    index("orders_closed_at_idx").on(t.organizationId, t.closedAt),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    organizationId: orgId(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    itemType: orderItemType().notNull(),
    serviceId: uuid().references(() => services.id, { onDelete: "set null" }),
    productId: uuid().references(() => products.id, { onDelete: "set null" }),
    description: text().notNull(),
    staffMemberId: uuid().references(() => staffMembers.id, { onDelete: "set null" }),
    quantity: smallint().notNull().default(1),
    unitPriceCents: integer().notNull(),
    discountCents: integer().notNull().default(0),
    totalCents: integer().notNull(),
    coveredBySubscription: boolean().notNull().default(false),
    clientSubscriptionId: uuid(),
    loyaltyReward: boolean().notNull().default(false),
    commissionPercent: numeric({ precision: 5, scale: 2, mode: "number" }),
    commissionCents: integer(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

export const orderPayments = pgTable(
  "order_payments",
  {
    id: id(),
    organizationId: orgId(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    paymentMethodId: uuid()
      .notNull()
      .references(() => paymentMethods.id, { onDelete: "restrict" }),
    amountCents: integer().notNull(),
    feeCents: integer().notNull().default(0),
    installments: smallint().notNull().default(1),
    receivedCents: integer(),
    changeCents: integer().notNull().default(0),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("order_payments_order_idx").on(t.orderId)],
);
