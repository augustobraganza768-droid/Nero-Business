
import { z } from "zod";

import { prisma } from "../../config/database.js";

import {
  hashPassword,
  verifyPassword,
  needsRehash,
} from "./password.service.js";

import {
  createSession,
  SessionCredentialsChangedError,
  type SessionTokens,
} from "./session.service.js";

import {
  assertLoginAllowed,
  recordFailedLogin,
  clearLoginFailures,
  LoginTemporarilyLockedError,
} from "./login-protection.service.js";

export const loginSchema = z.object({
  email: z.string()
    .trim()
    .email()
    .max(254)
    .toLowerCase(),

  password: z.string()
    .min(1)
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password exceeds maximum allowed size",
    ),
}).strict();

export interface LoginMetadata {
  ipAddress?: string;
  userAgent?: string;
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

let dummyHashPromise: Promise<string> | undefined;

function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword(
    "NeroBusinessDummyPassword2026!",
  );

  return dummyHashPromise;
}

async function ensureLoginAllowed(
  email: string,
): Promise<void> {
  try {
    await assertLoginAllowed(email);
  } catch (error: unknown) {
    if (error instanceof LoginTemporarilyLockedError) {
      throw new InvalidCredentialsError();
    }

    throw error;
  }
}

export async function loginUser(
  input: unknown,
  metadata: LoginMetadata = {},
) {
  const { email, password } = loginSchema.parse(input);

  await ensureLoginAllowed(email);

  const user = await prisma.user.findUnique({
    where: { email },
  });

  // Perform verification even for unknown accounts.

  const passwordHash =
    user?.passwordHash ?? await getDummyHash();

  const passwordMatches = await verifyPassword(
    password,
    passwordHash,
  );

  if (
    !user ||
    !user.isActive ||
    !user.passwordHash ||
    !passwordMatches
  ) {
    await recordFailedLogin(email);

    throw new InvalidCredentialsError();
  }

  let expectedPasswordHash = user.passwordHash;

  // Upgrade password hashing safely.

  if (needsRehash(expectedPasswordHash)) {
    const upgradedHash = await hashPassword(password);

    const updated = await prisma.user.updateMany({
      where: {
        id: user.id,
        passwordHash: expectedPasswordHash,
        isActive: true,
      },
      data: {
        passwordHash: upgradedHash,
      },
    });

    if (updated.count !== 1) {
      throw new InvalidCredentialsError();
    }

    expectedPasswordHash = upgradedHash;
  }

  await ensureLoginAllowed(email);

  // Create a session only if the verified password
  // hash is still current.

  let tokens: SessionTokens;

  try {
    tokens = await createSession({
      userId: user.id,
      ipAddress: metadata.ipAddress,
      userAgent: metadata.userAgent,
      expectedPasswordHash,
    });
  } catch (error: unknown) {
    if (
      error instanceof SessionCredentialsChangedError
    ) {
      throw new InvalidCredentialsError();
    }

    throw error;
  }

  await clearLoginFailures(email);

  return {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
    },
    tokens,
  };
}
