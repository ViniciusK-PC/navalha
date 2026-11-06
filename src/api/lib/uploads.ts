import "server-only";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/api/db";
import { uploadedFiles } from "@/api/db/schema";
import { ActionError } from "@/api/lib/actions";

/**
 * Armazenamento de imagens enviadas: tabela `uploaded_files` do Postgres.
 * A interface (saveUpload / readUpload) é pequena de propósito: para usar um bucket
 * (Vercel Blob, S3…) no futuro, basta trocar o corpo destas duas funções.
 */
export const FILES_URL_PREFIX = "/api/v1/arquivos/";

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
// A Vercel aceita no máximo ~4,5 MB por requisição; deixamos folga.
const MAX_BYTES = 4 * 1024 * 1024;

export async function saveUpload(file: File, options: { folder: string; kind: "image" }): Promise<string> {
  const ext = IMAGE_TYPES[file.type];
  if (options.kind === "image" && !ext) {
    throw new ActionError("Envie uma imagem JPG, PNG ou WebP.");
  }
  if (file.size > MAX_BYTES) throw new ActionError("A imagem deve ter no máximo 4 MB.");

  const safeFolder = options.folder.replace(/[^a-zA-Z0-9/_-]/g, "");
  const path = `${safeFolder}/${randomUUID()}.${ext}`;
  const data = Buffer.from(await file.arrayBuffer());
  const db = await getDb();
  await db.insert(uploadedFiles).values({ path, contentType: file.type, sizeBytes: data.length, data });
  return FILES_URL_PREFIX + path;
}

export async function readUpload(path: string): Promise<{ data: Buffer; type: string } | null> {
  if (path.includes("..") || path.startsWith("/")) return null;
  const db = await getDb();
  const [row] = await db
    .select({ data: uploadedFiles.data, type: uploadedFiles.contentType })
    .from(uploadedFiles)
    .where(eq(uploadedFiles.path, path))
    .limit(1);
  return row ? { data: Buffer.from(row.data), type: row.type } : null;
}

/** Caminho interno ("pasta/arquivo") a partir da URL devolvida por saveUpload. */
export function uploadPath(url: string): string {
  return url.startsWith(FILES_URL_PREFIX) ? url.slice(FILES_URL_PREFIX.length) : url;
}
