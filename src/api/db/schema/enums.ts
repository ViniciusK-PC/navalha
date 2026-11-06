import { pgEnum } from "drizzle-orm/pg-core";

// Identificadores em inglês; rótulos em pt-BR ficam em src/lib/i18n/pt-BR.ts.

export const appRole = pgEnum("app_role", ["admin", "receptionist", "barber", "client"]);
export const membershipStatus = pgEnum("membership_status", ["active", "invited", "disabled"]);
export const themePreference = pgEnum("theme_preference", ["light", "dark", "system"]);
export const authTokenType = pgEnum("auth_token_type", ["email_verification", "password_reset"]);

export const operationMode = pgEnum("operation_mode", ["appointments", "walk_in", "both"]);
export const commissionBase = pgEnum("commission_base", ["gross", "net_of_fees"]);
export const subscriptionCommissionMode = pgEnum("subscription_commission_mode", ["fixed", "percent"]);
export const loyaltyRewardType = pgEnum("loyalty_reward_type", [
  "free_service",
  "discount_amount",
  "discount_percent",
]);
export const pixKeyType = pgEnum("pix_key_type", ["cpf", "cnpj", "email", "phone", "random"]);

export const timeOffReason = pgEnum("time_off_reason", [
  "lunch",
  "day_off",
  "vacation",
  "appointment",
  "other",
]);

export const paymentMethodKind = pgEnum("payment_method_kind", [
  "pix",
  "cash",
  "debit",
  "credit",
  "credit_installments",
  "other",
]);
export const productCategory = pgEnum("product_category", [
  "hair",
  "beard",
  "drinks",
  "accessories",
  "other",
]);
export const stockMovementType = pgEnum("stock_movement_type", [
  "purchase",
  "sale",
  "adjustment",
  "internal_use",
  "loss",
  "sale_reversal",
]);

export const clientSource = pgEnum("client_source", [
  "instagram",
  "referral",
  "google",
  "walk_by",
  "online_booking",
  "other",
]);
export const clientNoteType = pgEnum("client_note_type", ["note", "whatsapp", "status_change", "system"]);
export const photoKind = pgEnum("photo_kind", ["before", "after", "reference"]);

export const appointmentStatus = pgEnum("appointment_status", [
  "scheduled",
  "confirmed",
  "arrived",
  "in_progress",
  "completed",
  "no_show",
  "cancelled",
]);
export const appointmentSource = pgEnum("appointment_source", ["online", "internal", "walk_in", "portal"]);
export const actorType = pgEnum("actor_type", ["staff", "client", "system"]);
export const dayPeriod = pgEnum("day_period", ["morning", "afternoon", "evening", "any"]);
export const waitlistStatus = pgEnum("waitlist_status", ["waiting", "notified", "booked", "removed"]);
export const queueStatus = pgEnum("queue_status", ["waiting", "called", "removed"]);

export const orderStatus = pgEnum("order_status", ["open", "closed", "cancelled"]);
export const orderItemType = pgEnum("order_item_type", ["service", "product"]);
export const cashSessionStatus = pgEnum("cash_session_status", ["open", "closed"]);
export const cashMovementType = pgEnum("cash_movement_type", ["withdrawal", "deposit"]);

export const commissionType = pgEnum("commission_type", ["service", "product", "subscription", "tip"]);
export const commissionStatus = pgEnum("commission_status", ["pending", "paid", "reversed"]);
export const expenseCategory = pgEnum("expense_category", [
  "rent",
  "energy",
  "water",
  "internet",
  "products",
  "commissions",
  "salaries",
  "marketing",
  "taxes",
  "accounting",
  "maintenance",
  "other",
]);
export const expenseStatus = pgEnum("expense_status", ["pending", "paid", "cancelled"]);

export const clientSubscriptionStatus = pgEnum("client_subscription_status", [
  "active",
  "past_due",
  "suspended",
  "paused",
  "cancelled",
]);
export const chargeStatus = pgEnum("charge_status", ["pending", "paid", "cancelled"]);
export const requestStatus = pgEnum("request_status", ["pending", "handled", "dismissed"]);
export const loyaltyTxType = pgEnum("loyalty_tx_type", ["earn", "redeem", "expire", "reversal"]);

export const messageChannel = pgEnum("message_channel", ["whatsapp", "email"]);
export const messageStatus = pgEnum("message_status", [
  "link_opened",
  "queued",
  "sent",
  "delivered",
  "failed",
]);
export const integrationStatus = pgEnum("integration_status", ["not_connected", "waitlist", "connected"]);
export const saasPlan = pgEnum("saas_plan", ["trial", "solo", "barbearia", "premium"]);
export const saasStatus = pgEnum("saas_status", ["trialing", "active", "past_due", "cancelled"]);
