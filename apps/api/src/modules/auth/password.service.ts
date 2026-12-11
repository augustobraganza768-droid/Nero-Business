
import bcrypt from "bcryptjs";

import { env } from "../../config/env.js";

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_BYTES = 72;

export function validatePassword(
  password: string,
): void {
  if (
    Array.from(password).length < PASSWORD_MIN_LENGTH
  ) {
    throw new Error(
      `Password must contain at least ${PASSWORD_MIN_LENGTH} characters`,
    );
  }

  if (
    Buffer.byteLength(password, "utf8") >
    PASSWORD_MAX_BYTES
  ) {
    throw new Error(
      "Password exceeds the maximum supported length",
    );
  }
}

export async function hashPassword(
  password: string,
): Promise<string> {
  validatePassword(password);

  return bcrypt.hash(
    password,
    env.BCRYPT_ROUNDS,
  );
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  if (
    Buffer.byteLength(password, "utf8") >
    PASSWORD_MAX_BYTES
  ) {
    return false;
  }

  return bcrypt.compare(
    password,
    passwordHash,
  );
}

export function needsRehash(
  passwordHash: string,
): boolean {
  return (
    bcrypt.getRounds(passwordHash) <
    env.BCRYPT_ROUNDS
  );
}
