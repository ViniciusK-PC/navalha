import { ActionError, runAction, type ActionResult } from "@/api/lib/actions";
import { requireActionContext } from "@/api/lib/auth/context";
import { getDb } from "@/api/db";
import { seedDemo } from "@/api/modules/demo/seed";
import { clearDemo, hasDemoData } from "@/api/modules/demo/server";

export async function seedDemoData(): Promise<ActionResult<{ clients: number; appointments: number }>> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    if (await hasDemoData(ctx.organization.id)) throw new ActionError("Os dados de demonstração já estão aqui. Remova-os antes de criar de novo.");
    const db = await getDb();
    const result = await db.transaction((tx) => seedDemo(tx, ctx.organization.id, ctx.user.id));
    return result;
  }, "Dados de demonstração criados! Explore à vontade.");
}

export async function clearDemoData(): Promise<ActionResult> {
  return runAction(async () => {
    const ctx = await requireActionContext("settings.organization");
    const db = await getDb();
    await db.transaction((tx) => clearDemo(tx, ctx.organization.id));
    return undefined;
  }, "Dados de demonstração removidos.");
}
