import "server-only";
import { hash, verify } from "@node-rs/argon2";

/**
 * Argon2id password hashing (OWASP recommended parameters for interactive logins).
 */
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, OPTIONS);
}

export async function verifyPassword(passwordHash: string, plain: string): Promise<boolean> {
  try {
    return await verify(passwordHash, plain);
  } catch {
    return false;
  }
}

/** Password policy shared by staff creation & password reset. */
export const PASSWORD_MIN_LENGTH = 8;
