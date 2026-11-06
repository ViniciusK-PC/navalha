import { integer, pgTable, text } from "drizzle-orm/pg-core";
import { tz } from "@/api/db/schema/columns";

/** Contadores do limite de tentativas (veja api/lib/rate-limit.ts). */
export const rateLimits = pgTable("rate_limits", {
  key: text().primaryKey(),
  count: integer().notNull(),
  resetAt: tz().notNull(),
});
