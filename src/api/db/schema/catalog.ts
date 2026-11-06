import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "@/api/db/schema/auth";
import { id, timestamps, tz } from "@/api/db/schema/columns";
import { paymentMethodKind, productCategory, stockMovementType } from "@/api/db/schema/enums";
import { orgId } from "@/api/db/schema/organizations";

export const serviceCategories = pgTable(
  "service_categories",
  {
    id: id(),
    organizationId: orgId(),
    name: text().notNull(),
    sortOrder: smallint().notNull().default(0),
    ...timestamps,
  },
  (t) => [index("service_categories_org_idx").on(t.organizationId)],
);

export const services = pgTable(
  "services",
  {
    id: id(),
    organizationId: orgId(),
    categoryId: uuid().references(() => serviceCategories.id, { onDelete: "set null" }),
    name: text().notNull(),
    description: text(),
    durationMin: smallint().notNull(),
    priceCents: integer().notNull(),
    priceFrom: boolean().notNull().default(false),
    commissionPercent: numeric({ precision: 5, scale: 2, mode: "number" }),
    onlineBooking: boolean().notNull().default(true),
    imageUrl: text(),
    sortOrder: smallint().notNull().default(0),
    isActive: boolean().notNull().default(true),
    isDemo: boolean().notNull().default(false),
    deletedAt: tz(),
    ...timestamps,
  },
  (t) => [index("services_org_idx").on(t.organizationId)],
);

export const paymentMethods = pgTable(
  "payment_methods",
  {
    id: id(),
    organizationId: orgId(),
    kind: paymentMethodKind().notNull(),
    label: text().notNull(),
    feePercent: numeric({ precision: 5, scale: 2, mode: "number" }).notNull().default(0),
    fixedFeeCents: integer().notNull().default(0),
    settlementDays: smallint().notNull().default(0),
    sortOrder: smallint().notNull().default(0),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [index("payment_methods_org_idx").on(t.organizationId)],
);

export const products = pgTable(
  "products",
  {
    id: id(),
    organizationId: orgId(),
    name: text().notNull(),
    category: productCategory().notNull().default("other"),
    brand: text(),
    barcode: text(),
    imageUrl: text(),
    costCents: integer().notNull().default(0),
    priceCents: integer().notNull(),
    minStock: integer().notNull().default(0),
    commissionPercent: numeric({ precision: 5, scale: 2, mode: "number" }),
    internalUse: boolean().notNull().default(false),
    isActive: boolean().notNull().default(true),
    isDemo: boolean().notNull().default(false),
    deletedAt: tz(),
    ...timestamps,
  },
  (t) => [index("products_org_idx").on(t.organizationId)],
);

// Estoque atual = soma das movimentações (quantidade com sinal).
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: id(),
    organizationId: orgId(),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    type: stockMovementType().notNull(),
    quantity: integer().notNull(),
    unitCostCents: integer(),
    supplier: text(),
    orderItemId: uuid(),
    reason: text(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    isDemo: boolean().notNull().default(false),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("stock_movements_product_idx").on(t.productId)],
);
