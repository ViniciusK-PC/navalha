import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  time,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/api/db/schema/auth";
import { id, timestamps, tz } from "@/api/db/schema/columns";
import {
  appRole,
  commissionBase,
  integrationStatus,
  loyaltyRewardType,
  membershipStatus,
  operationMode,
  pixKeyType,
  requestStatus,
  saasPlan,
  saasStatus,
  subscriptionCommissionMode,
} from "@/api/db/schema/enums";

export const organizations = pgTable(
  "organizations",
  {
    id: id(),
    name: text().notNull(),
    slug: text().notNull(),
    legalName: text(),
    document: text(), // CPF ou CNPJ
    phone: text(),
    whatsapp: text(),
    email: text(),
    instagram: text(),
    description: text(),
    cep: text(),
    street: text(),
    number: text(),
    complement: text(),
    district: text(),
    city: text(),
    state: text(),
    logoUrl: text(),
    coverUrl: text(),
    accentColor: text(),
    timezone: text().notNull().default("America/Sao_Paulo"),
    onboardingStep: smallint().notNull().default(1),
    onboardingCompletedAt: tz(),
    nextOrderNumber: integer().notNull().default(1),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    deletedAt: tz(),
    ...timestamps,
  },
  (t) => [uniqueIndex("organizations_slug_unique").on(t.slug)],
);

export const orgId = () =>
  uuid()
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" });

export const organizationSettings = pgTable("organization_settings", {
  organizationId: uuid()
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  operationMode: operationMode().notNull().default("appointments"),
  onlineBookingEnabled: boolean().notNull().default(true),
  slotIntervalMin: smallint().notNull().default(15),
  minAdvanceMin: integer().notNull().default(60),
  maxAdvanceDays: smallint().notNull().default(30),
  bufferMin: smallint().notNull().default(0),
  allowChooseBarber: boolean().notNull().default(true),
  cancelDeadlineHours: smallint().notNull().default(2),
  maxFutureBookingsPerClient: smallint().notNull().default(2),
  blockAfterNoShows: smallint().notNull().default(3),
  confirmationMessage: text(),
  googleReviewUrl: text(),
  requireOpenCash: boolean().notNull().default(true),
  maxDiscountPercentStaff: numeric({ precision: 5, scale: 2, mode: "number" }).notNull().default(10),
  pixKeyType: pixKeyType(),
  pixKey: text(),
  pixBeneficiaryName: text(),
  pixCity: text(),
  commissionBase: commissionBase().notNull().default("gross"),
  tipsToBarber: boolean().notNull().default(true),
  subscriptionCommissionMode: subscriptionCommissionMode().notNull().default("fixed"),
  subscriptionCommissionValue: integer().notNull().default(1500), // centavos (fixo) ou % inteiro
  clubToleranceDays: smallint().notNull().default(5),
  loyaltyEnabled: boolean().notNull().default(false),
  loyaltyStampsRequired: smallint().notNull().default(10),
  loyaltyMinAmountCents: integer().notNull().default(0),
  loyaltyRewardType: loyaltyRewardType().notNull().default("free_service"),
  loyaltyRewardServiceId: uuid(),
  loyaltyRewardValue: integer().notNull().default(0),
  loyaltyValidityMonths: smallint().notNull().default(12),
  defaultReturnDays: smallint().notNull().default(21),
  barbersSeeClientPhone: boolean().notNull().default(false),
  barbersCanCheckout: boolean().notNull().default(false),
  barbersCanBlockTime: boolean().notNull().default(true),
  barbersSeeTotalRevenue: boolean().notNull().default(false),
  lastMaintenanceAt: tz(),
  ...timestamps,
});

export const openingHours = pgTable(
  "opening_hours",
  {
    id: id(),
    organizationId: orgId(),
    weekday: smallint().notNull(), // 0 = domingo … 6 = sábado
    startTime: time().notNull(),
    endTime: time().notNull(),
  },
  (t) => [index("opening_hours_org_idx").on(t.organizationId, t.weekday)],
);

export const closedDates = pgTable(
  "closed_dates",
  {
    id: id(),
    organizationId: orgId(),
    date: date({ mode: "string" }).notNull(),
    reason: text(),
  },
  (t) => [unique("closed_dates_org_date_unique").on(t.organizationId, t.date)],
);

export const memberships = pgTable(
  "memberships",
  {
    id: id(),
    organizationId: orgId(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: appRole().notNull(),
    isOwner: boolean().notNull().default(false),
    status: membershipStatus().notNull().default("active"),
    ...timestamps,
  },
  (t) => [
    unique("memberships_org_user_unique").on(t.organizationId, t.userId),
    index("memberships_user_idx").on(t.userId),
  ],
);

export const platformAdmins = pgTable("platform_admins", {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: tz().notNull().defaultNow(),
});

export const invitations = pgTable(
  "invitations",
  {
    id: id(),
    organizationId: orgId(),
    email: text().notNull(),
    role: appRole().notNull(),
    staffMemberId: uuid(),
    tokenHash: text().notNull(),
    expiresAt: tz().notNull(),
    acceptedAt: tz(),
    revokedAt: tz(),
    invitedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("invitations_token_unique").on(t.tokenHash),
    index("invitations_org_idx").on(t.organizationId),
  ],
);

export const saasSubscriptions = pgTable("saas_subscriptions", {
  organizationId: uuid()
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  plan: saasPlan().notNull().default("trial"),
  status: saasStatus().notNull().default("trialing"),
  trialEndsAt: tz(),
  currentPeriodEnd: tz(),
  provider: text(),
  providerCustomerId: text(),
  providerSubscriptionId: text(),
  ...timestamps,
});

export const planChangeRequests = pgTable("plan_change_requests", {
  id: id(),
  organizationId: orgId(),
  requestedPlan: saasPlan().notNull(),
  requestedBy: uuid().references(() => users.id, { onDelete: "set null" }),
  status: requestStatus().notNull().default("pending"),
  notes: text(),
  createdAt: tz().notNull().defaultNow(),
});

export const integrationSettings = pgTable(
  "integration_settings",
  {
    id: id(),
    organizationId: orgId(),
    provider: text().notNull(),
    status: integrationStatus().notNull().default("not_connected"),
    config: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    connectedAt: tz(),
    ...timestamps,
  },
  (t) => [unique("integration_settings_org_provider_unique").on(t.organizationId, t.provider)],
);
