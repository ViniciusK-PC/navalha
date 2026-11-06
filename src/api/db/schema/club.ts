import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { paymentMethods, services } from "@/api/db/schema/catalog";
import { clients } from "@/api/db/schema/clients";
import { id, timestamps, tz } from "@/api/db/schema/columns";
import { chargeStatus, clientSubscriptionStatus, loyaltyTxType, requestStatus } from "@/api/db/schema/enums";
import { orgId } from "@/api/db/schema/organizations";
import { orders } from "@/api/db/schema/sales";
import { staffMembers } from "@/api/db/schema/staff";

export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: id(),
    organizationId: orgId(),
    name: text().notNull(),
    description: text(),
    priceCents: integer().notNull(),
    minDaysBetweenUses: smallint().notNull().default(0),
    allowedWeekdays: smallint().array(),
    isActive: boolean().notNull().default(true),
    showPublic: boolean().notNull().default(true),
    isDemo: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [index("subscription_plans_org_idx").on(t.organizationId)],
);

export const subscriptionPlanServices = pgTable(
  "subscription_plan_services",
  {
    planId: uuid()
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: "cascade" }),
    serviceId: uuid()
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
    quantityPerCycle: smallint(), // nulo = ilimitado
  },
  (t) => [primaryKey({ columns: [t.planId, t.serviceId] })],
);

export const subscriptionPlanStaff = pgTable(
  "subscription_plan_staff",
  {
    planId: uuid()
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: "cascade" }),
    staffMemberId: uuid()
      .notNull()
      .references(() => staffMembers.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.planId, t.staffMemberId] })],
);

export const clientSubscriptions = pgTable(
  "client_subscriptions",
  {
    id: id(),
    organizationId: orgId(),
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    planId: uuid()
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: "restrict" }),
    status: clientSubscriptionStatus().notNull().default("active"),
    priceCents: integer().notNull(),
    dueDay: smallint().notNull(),
    startedAt: date({ mode: "string" }).notNull(),
    currentPeriodStart: date({ mode: "string" }).notNull(),
    currentPeriodEnd: date({ mode: "string" }).notNull(),
    pausedUntil: date({ mode: "string" }),
    cancelledAt: tz(),
    cancelReason: text(),
    provider: text().notNull().default("manual"),
    providerSubscriptionId: text(),
    isDemo: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [index("client_subscriptions_org_idx").on(t.organizationId, t.status)],
);

export const subscriptionCharges = pgTable(
  "subscription_charges",
  {
    id: id(),
    organizationId: orgId(),
    clientSubscriptionId: uuid()
      .notNull()
      .references(() => clientSubscriptions.id, { onDelete: "cascade" }),
    periodStart: date({ mode: "string" }).notNull(),
    periodEnd: date({ mode: "string" }).notNull(),
    dueDate: date({ mode: "string" }).notNull(),
    amountCents: integer().notNull(),
    status: chargeStatus().notNull().default("pending"),
    paidAt: tz(),
    paymentMethodId: uuid().references(() => paymentMethods.id, { onDelete: "set null" }),
    providerPaymentId: text(),
    checkoutUrl: text(),
    isDemo: boolean().notNull().default(false),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [unique("subscription_charges_period_unique").on(t.clientSubscriptionId, t.periodStart)],
);

export const subscriptionUsages = pgTable("subscription_usages", {
  id: id(),
  organizationId: orgId(),
  clientSubscriptionId: uuid()
    .notNull()
    .references(() => clientSubscriptions.id, { onDelete: "cascade" }),
  orderItemId: uuid(),
  serviceId: uuid()
    .notNull()
    .references(() => services.id, { onDelete: "restrict" }),
  usedAt: tz().notNull().defaultNow(),
  isDemo: boolean().notNull().default(false),
});

export const subscriptionRequests = pgTable("subscription_requests", {
  id: id(),
  organizationId: orgId(),
  planId: uuid().references(() => subscriptionPlans.id, { onDelete: "set null" }),
  name: text().notNull(),
  phoneWhatsapp: text().notNull(),
  status: requestStatus().notNull().default("pending"),
  isDemo: boolean().notNull().default(false),
  createdAt: tz().notNull().defaultNow(),
});

export const loyaltyCards = pgTable(
  "loyalty_cards",
  {
    id: id(),
    organizationId: orgId(),
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    stamps: smallint().notNull().default(0),
    rewardsAvailable: smallint().notNull().default(0),
    isDemo: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [unique("loyalty_cards_client_unique").on(t.clientId)],
);

export const loyaltyTransactions = pgTable("loyalty_transactions", {
  id: id(),
  organizationId: orgId(),
  clientId: uuid()
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  orderId: uuid().references(() => orders.id, { onDelete: "set null" }),
  type: loyaltyTxType().notNull(),
  stamps: integer().notNull(),
  isDemo: boolean().notNull().default(false),
  createdAt: tz().notNull().defaultNow(),
});
