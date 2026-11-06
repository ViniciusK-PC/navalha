import "server-only";
import { getCookie } from "@/api/http/request-context";

/**
 * "Visualizar como": o administrador vê o sistema como a recepção, um barbeiro ou o portal de um cliente.
 * É só leitura e só vale para quem é administrador de verdade (conferido a cada requisição).
 */
export const VIEW_AS_COOKIE = "navalha_view_as";

export type ViewAs = { role: "receptionist" } | { role: "barber"; staffId: string } | { role: "client"; clientId: string };

const UUID = /^[0-9a-f-]{36}$/i;

export async function readViewAs(): Promise<ViewAs | null> {
  const raw = getCookie(VIEW_AS_COOKIE);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as ViewAs;
    if (v.role === "receptionist") return v;
    if (v.role === "barber" && UUID.test(v.staffId)) return v;
    if (v.role === "client" && UUID.test(v.clientId)) return v;
  } catch {}
  return null;
}
