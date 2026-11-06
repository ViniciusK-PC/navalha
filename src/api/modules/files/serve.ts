import { getAppContext } from "@/api/lib/auth/context";
import { readUpload } from "@/api/lib/uploads";
import { getPortalContext } from "@/api/modules/portal/context";

/**
 * GET /api/v1/arquivos/<pasta>/.../<arquivo>
 * - Imagens públicas (logos, fotos da equipe, de produtos e de perfil): qualquer pessoa, com cache longo.
 * - Fotos de clientes (clientes/<barbearia>/<cliente>/<arquivo>): a equipe da própria barbearia vê todas;
 *   o cliente, só as dele (portal).
 */
export async function serveFile(segments: string[]): Promise<Response> {
  if (segments.length === 0) return notFound();
  const path = segments.join("/");
  const isPrivate = segments[0] === "clientes";

  if (isPrivate) {
    const ctx = await getAppContext();
    const allowed = ctx
      ? segments[1] === ctx.organization.id
      : await getPortalContext().then((p) => !!p && segments[1] === p.organization.id && segments[2] === p.client.id);
    if (!allowed) return new Response("Não autorizado", { status: 401 });
  }

  const file = await readUpload(path);
  if (!file) return notFound();

  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.type,
      "Cache-Control": isPrivate ? "private, max-age=3600" : "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function notFound() {
  return new Response("Não encontrado", { status: 404 });
}
