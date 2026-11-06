import "server-only";
import { getHeader } from "@/api/http/request-context";

/** Endereço base do sistema (ex.: http://localhost:3000), para links em e-mails e convites. */
export async function getBaseUrl(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const host = getHeader("x-forwarded-host") ?? getHeader("host") ?? "localhost:3000";
  const proto = getHeader("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
