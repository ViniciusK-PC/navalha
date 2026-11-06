import { index, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { id, timestamps, tz } from "@/api/db/schema/columns";
import { authTokenType, themePreference } from "@/api/db/schema/enums";

// Contas de acesso (substitui auth.users + profiles do Supabase).
export const users = pgTable(
  "users",
  {
    id: id(),
    email: text().notNull(), // sempre minúsculo
    passwordHash: text().notNull(),
    fullName: text().notNull(),
    phone: text(),
    avatarUrl: text(),
    theme: themePreference().notNull().default("system"),
    emailVerifiedAt: tz(),
    lastOrganizationId: uuid(),
    // Preferências de notificação por tipo (ex.: { online_booking: false }); ausente = ligado.
    notificationPrefs: jsonb().$type<Record<string, boolean>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text().primaryKey(), // sha256 do token do cookie
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: tz().notNull(),
    userAgent: text(),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: authTokenType().notNull(),
    tokenHash: text().notNull(),
    expiresAt: tz().notNull(),
    usedAt: tz(),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [uniqueIndex("auth_tokens_hash_unique").on(t.tokenHash)],
);

// Caixa de saída de e-mails. Em desenvolvimento os e-mails ficam visíveis em /dev/emails;
// no futuro um provedor (Resend/SMTP) envia o que estiver aqui.
export const emailOutbox = pgTable("email_outbox", {
  id: id(),
  toEmail: text().notNull(),
  subject: text().notNull(),
  html: text().notNull(),
  text: text().notNull(),
  template: text().notNull(),
  provider: text().notNull().default("dev_outbox"),
  sentAt: tz(),
  createdAt: tz().notNull().defaultNow(),
});
