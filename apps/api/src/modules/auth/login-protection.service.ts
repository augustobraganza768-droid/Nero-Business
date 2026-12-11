
import { createHmac } from "node:crypto";

import { prisma } from "../../config/database.js";
import { env } from "../../config/env.js";

const MAX_FAILED_ATTEMPTS = 5;

const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

const LOCK_DURATION_MS = 15 * 60 * 1000;

const RECORD_RETENTION_MS = 24 * 60 * 60 * 1000;

export class LoginTemporarilyLockedError extends Error {
  constructor() {
    super("Unable to authenticate at this time");
    this.name = "LoginTemporarilyLockedError";
  }
}

function hashIdentifier(email: string): string {
  const normalizedEmail = email.trim().toLowerCase();

  return createHmac("sha256", env.JWT_ACCESS_SECRET)
    .update("nero-login-protection:")
    .update(normalizedEmail)
    .digest("hex");
}

export async function assertLoginAllowed(
  email: string,
): Promise<void> {
  const identifierHash = hashIdentifier(email);

  const protection =
    await prisma.loginProtection.findUnique({
      where: { identifierHash },
    });

  if (
    protection?.lockedUntil &&
    protection.lockedUntil > new Date()
  ) {
    throw new LoginTemporarilyLockedError();
  }
}

export async function recordFailedLogin(
  email: string,
): Promise<void> {
  const identifierHash = hashIdentifier(email);

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${identifierHash}, 0)
      )::text
    `;

    const now = new Date();

    const protection =
      await tx.loginProtection.findUnique({
        where: { identifierHash },
      });

    if (
      protection?.lockedUntil &&
      protection.lockedUntil > now
    ) {
      return;
    }

    const windowExpired =
      !protection ||
      now.getTime() -
        protection.windowStartedAt.getTime() >=
        ATTEMPT_WINDOW_MS;

    const previousLockExpired =
      !!protection?.lockedUntil &&
      protection.lockedUntil <= now;

    const resetWindow =
      windowExpired || previousLockExpired;

    const failedAttempts = resetWindow
      ? 1
      : (protection?.failedAttempts ?? 0) + 1;

    const lockedUntil =
      failedAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(now.getTime() + LOCK_DURATION_MS)
        : null;

    const windowStartedAt = resetWindow
      ? now
      : (protection?.windowStartedAt ?? now);

    await tx.loginProtection.upsert({
      where: { identifierHash },

      create: {
        identifierHash,
        failedAttempts,
        windowStartedAt,
        lastAttemptAt: now,
        lockedUntil,
      },

      update: {
        failedAttempts,
        windowStartedAt,
        lastAttemptAt: now,
        lockedUntil,
      },
    });
  });
}

export async function clearLoginFailures(
  email: string,
): Promise<void> {
  const identifierHash = hashIdentifier(email);

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${identifierHash}, 0)
      )::text
    `;

    await tx.loginProtection.deleteMany({
      where: { identifierHash },
    });
  });
}

export async function getLoginProtectionStatus(
  email: string,
): Promise<{
  failedAttempts: number;
  isLocked: boolean;
  lockedUntil: Date | null;
}> {
  const identifierHash = hashIdentifier(email);

  const protection =
    await prisma.loginProtection.findUnique({
      where: { identifierHash },
    });

  const now = new Date();

  const isLocked =
    !!protection?.lockedUntil &&
    protection.lockedUntil > now;

  const windowExpired =
    !protection ||
    now.getTime() -
      protection.windowStartedAt.getTime() >=
      ATTEMPT_WINDOW_MS;

  const previousLockExpired =
    !!protection?.lockedUntil &&
    protection.lockedUntil <= now;

  const failedAttempts =
    !isLocked && (windowExpired || previousLockExpired)
      ? 0
      : (protection?.failedAttempts ?? 0);

  return {
    failedAttempts,
    isLocked,
    lockedUntil: isLocked
      ? (protection?.lockedUntil ?? null)
      : null,
  };
}

export async function cleanupLoginProtections(): Promise<number> {
  const now = new Date();

  const cutoff = new Date(
    now.getTime() - RECORD_RETENTION_MS,
  );

  const result = await prisma.loginProtection.deleteMany({
    where: {
      lastAttemptAt: {
        lt: cutoff,
      },

      OR: [
        { lockedUntil: null },
        { lockedUntil: { lte: now } },
      ],
    },
  });

  return result.count;
}
