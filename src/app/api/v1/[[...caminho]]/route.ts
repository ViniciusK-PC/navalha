import { handleApiRequest } from "@/api";

// Ponto único em que o Next entrega as chamadas /api/v1/* para a API (src/api).
// Toda a lógica da API fica em src/api; esta rota só repassa o pedido.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const handler = (request: Request) => handleApiRequest(request);

export { handler as GET, handler as HEAD, handler as POST };
