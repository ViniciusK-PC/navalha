import { eq } from "drizzle-orm";
import { ActionError, parseInput, runAction, type ActionResult } from "@/api/lib/actions";
import { hashPassword, verifyPassword } from "@/api/lib/auth/crypto";
import { getSessionUser } from "@/api/lib/auth/session";
import { getDb } from "@/api/db";
import { users } from "@/api/db/schema";
import { normalizeWhatsapp } from "@/shared/validators";
import { saveUpload } from "@/api/lib/uploads";
import {
  changePasswordSchema,
  profileSchema,
  type ChangePasswordInput,
  type ProfileInput,
} from "@/shared/schemas/profile";

async function requireSessionUser() {
  const user = await getSessionUser();
  if (!user) throw new ActionError("Sua sessão expirou. Entre novamente.");
  return user;
}

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireSessionUser();
    const data = parseInput(profileSchema, input);
    const db = await getDb();
    await db
      .update(users)
      .set({ fullName: data.fullName, phone: data.phone ? normalizeWhatsapp(data.phone) : null })
      .where(eq(users.id, user.id));
    return undefined;
  }, "Alterações salvas.");
}

export async function updateAvatar(formData: FormData): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const user = await requireSessionUser();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ActionError("Selecione uma imagem.");
    const url = await saveUpload(file, { folder: `usuarios/${user.id}`, kind: "image" });
    const db = await getDb();
    await db.update(users).set({ avatarUrl: url }).where(eq(users.id, user.id));
    return { url };
  }, "Foto atualizada.");
}

export async function changePassword(input: ChangePasswordInput): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireSessionUser();
    const data = parseInput(changePasswordSchema, input);
    if (!(await verifyPassword(data.currentPassword, user.passwordHash))) {
      throw new ActionError("Senha atual incorreta.", { currentPassword: "Senha atual incorreta." });
    }
    const db = await getDb();
    await db.update(users).set({ passwordHash: await hashPassword(data.newPassword) }).where(eq(users.id, user.id));
    return undefined;
  }, "Senha alterada com sucesso.");
}

export async function updateTheme(theme: "light" | "dark" | "system"): Promise<void> {
  const user = await getSessionUser();
  if (!user || !["light", "dark", "system"].includes(theme)) return;
  const db = await getDb();
  await db.update(users).set({ theme }).where(eq(users.id, user.id));
}
