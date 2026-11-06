import { customType, index, integer, pgTable, text } from "drizzle-orm/pg-core";
import { tz } from "@/api/db/schema/columns";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/**
 * Imagens enviadas (logos, fotos de perfil, equipe, produtos e fotos de clientes).
 * Ficam no próprio Postgres: nada de disco local, funciona igual na Vercel.
 * `path` é a "pasta/arquivo" usada na URL (/api/v1/arquivos/<path>).
 */
export const uploadedFiles = pgTable(
  "uploaded_files",
  {
    path: text().primaryKey(),
    contentType: text().notNull(),
    sizeBytes: integer().notNull(),
    data: bytea().notNull(),
    createdAt: tz().notNull().defaultNow(),
  },
  (t) => [index("uploaded_files_created_idx").on(t.createdAt)],
);
