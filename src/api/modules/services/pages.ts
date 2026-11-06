import { requireActionContext } from "@/api/lib/auth/context";
import { listServiceCatalog } from "@/api/modules/services/queries";

/** Catálogo de serviços: categorias, serviços e barbeiros (os filtros de busca são aplicados na tela). */
export async function getServicesPage() {
  const ctx = await requireActionContext("services.view", { read: true });
  return listServiceCatalog(ctx.organization.id);
}
