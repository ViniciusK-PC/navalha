import { redirect } from "next/navigation";
import { requireAppContext } from "@/web/lib/session";
import { can } from "@/shared/permissions";

export default async function SettingsIndex() {
  const ctx = await requireAppContext({ permission: "profile.edit" });
  redirect(can(ctx.role, "settings.organization") ? "/app/configuracoes/barbearia" : "/app/configuracoes/perfil");
}
