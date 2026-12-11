
import { randomBytes, createHash } from "node:crypto";

import { prisma } from "../../config/database.js";

import {
  hashPassword,
  validatePassword,
} from "./password.service.js";

const TOKEN_EXPIRATION_MINUTES = 15;

export class PasswordRecoveryError extends Error {
  constructor() {
    super("Invalid or expired password recovery token");
    this.name = "PasswordRecoveryError";
  }
}

function hashRecoveryToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

export async function createPasswordRecoveryToken(
  email: string,
) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (
    !user ||
    !user.isActive ||
    !user.emailVerifiedAt ||
    !user.passwordHash
  ) {
    return null;
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = hashRecoveryToken(token);

  const expiresAt = new Date(
    Date.now() + TOKEN_EXPIRATION_MINUTES * 60 * 1000,
  );

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM users
      WHERE id = ${user.id}
      FOR UPDATE
    `;

    const currentUser = await tx.user.findUnique({
      where: { id: user.id },
    });

    if (
      !currentUser ||
      !currentUser.isActive ||
      !currentUser.emailVerifiedAt ||
      !currentUser.passwordHash ||
      currentUser.email !== normalizedEmail
    ) {
      return null;
    }

    await tx.passwordResetToken.updateMany({
      where: {
        userId: currentUser.id,
        consumedAt: null,
      },
      data: {
        consumedAt: new Date(),
      },
    });

    await tx.passwordResetToken.create({
      data: {
        userId: currentUser.id,
        email: currentUser.email,
        tokenHash,
        expiresAt,
      },
    });

    return {
      token,
      email: currentUser.email,
      firstName: currentUser.firstName,
      expiresAt,
    };
  });
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<{ success: boolean }> {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    throw new PasswordRecoveryError();
  }

  validatePassword(newPassword);

  const tokenHash = hashRecoveryToken(token);

  const reference = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
  });

  if (
    !reference ||
    reference.consumedAt ||
    reference.expiresAt <= new Date()
  ) {
    throw new PasswordRecoveryError();
  }

  const passwordHash = await hashPassword(newPassword);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM users
      WHERE id = ${reference.userId}
      FOR UPDATE
    `;

    const recovery = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    const now = new Date();

    if (
      !recovery ||
      recovery.consumedAt ||
      recovery.expiresAt <= now ||
      !recovery.user.isActive ||
      !recovery.user.emailVerifiedAt ||
      !recovery.user.passwordHash ||
      recovery.email !== recovery.user.email
    ) {
      throw new PasswordRecoveryError();
    }

    const consumed = await tx.passwordResetToken.updateMany({
      where: {
        id: recovery.id,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        consumedAt: now,
      },
    });

    if (consumed.count !== 1) {
      throw new PasswordRecoveryError();
    }

    await tx.user.update({
      where: { id: recovery.userId },
      data: { passwordHash },
    });

    await tx.passwordResetToken.updateMany({
      where: {
        userId: recovery.userId,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    await tx.session.updateMany({
      where: {
        userId: recovery.userId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
        revocationReason: "PASSWORD_RESET",
      },
    });

    await tx.refreshToken.updateMany({
      where: {
        session: {
          userId: recovery.userId,
        },
        revokedAt: null,
      },
      data: {
        revokedAt: now,
      },
    });

    return { success: true };
  });
}

export async function cleanupPasswordRecoveryTokens(): Promise<number> {
  const result = await prisma.passwordResetToken.deleteMany({
    where: {
      expiresAt: {
        lte: new Date(),
      },
    },
  });

  return result.count;
}
