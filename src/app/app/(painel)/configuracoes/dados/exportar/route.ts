import { apiServerRaw } from "@/web/api/server";

// Baixa todos os dados da barbearia (ZIP de planilhas). A API confere que é a administração.
export async function GET() {
  return apiServerRaw("settings", "exportOrganizationData");
}
