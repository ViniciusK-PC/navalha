import { apiServerRaw } from "@/web/api/server";

// Baixa os clientes em CSV (a API monta o arquivo e confere a permissão).
export async function GET() {
  return apiServerRaw("clients", "exportClientsCsv");
}
