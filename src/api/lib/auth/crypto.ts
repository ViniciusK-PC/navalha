import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Token aleatório para links (convite, confirmação de e-mail, sessão). */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Guardamos só o hash do token no banco. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
