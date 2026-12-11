
import { z } from "zod";

import { prisma } from "../../config/database.js";

import {
  hashPassword,
  verifyPassword,
  validatePassword,
} from "./password.service.js";

export const changePasswordSchema = z.object({
  currentPassword: z.string()
    .min(1)
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password exceeds maximum allowed size",
    ),

  newPassword: z.string()
    .refine(
      (value) => [...value].length >= 12,
      "Password must contain at least 12 characters",
    )
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password exceeds maximum allowed size",
    ),
}).strict();

export class PasswordChangeError extends Error {
  constructor() {
    super("Unable to change password");
    this.name = "PasswordChangeError";
  }
}

export class PasswordReuseError extends Error {
  constructor() {
    super("New password must differ from current password");
    this.name = "PasswordReuseError";
  }
}

export async function changePassword(
  userId: string,
  sessionId: string,
  input: unknown,
): Promise<{
  success: boolean;
  revokedSessions: number;
}> {
  const {
    currentPassword,
    newPassword,
  } = changePasswordSchema.parse(input);

  validatePassword(newPassword);

  const user = await prisma.user.findUnique({
    where: { id: userId },

    select: {
      id: true,
      passwordHash: true,
      isActive: true,
      emailVerifiedAt: true,
    },
  });

  if (
    !user ||
    !user.isActive ||
    !user.emailVerifiedAt ||
    !user.passwordHash
  ) {
    throw new PasswordChangeError();
  }

  const currentPasswordHash = user.passwordHash;

  const passwordMatches = await verifyPassword(
    currentPassword,
    currentPasswordHash,
  );

  if (!passwordMatches) {
    throw new PasswordChangeError();
  }

  const passwordReused = await verifyPassword(
    newPassword,
    currentPasswordHash,
  );

  if (passwordReused) {
    throw new PasswordReuseError();
  }

  const newPasswordHash = await hashPassword(
    newPassword,
  );

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id
      FROM users
      WHERE id = ${userId}
      FOR UPDATE
    `;

    const currentUser = await tx.user.findUnique({
      where: { id: userId },

      select: {
        passwordHash: true,
        isActive: true,
        emailVerifiedAt: true,
      },
    });

    if (
      !currentUser ||
      !currentUser.isActive ||
      !currentUser.emailVerifiedAt ||
      currentUser.passwordHash !== currentPasswordHash
    ) {
      throw new PasswordChangeError();
    }

    await tx.$queryRaw`
      SELECT id
      FROM sessions
      WHERE id = ${sessionId}
      AND "userId" = ${userId}
      FOR UPDATE
    `;

    const now = new Date();

    const session = await tx.session.findFirst({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        expiresAt: {
          gt: now,
        },
      },
    });

    if (!session) {
      throw new PasswordChangeError();
    }

    // Update the password.

    await tx.user.update({
      where: { id: userId },

      data: {
        passwordHash: newPasswordHash,
      },
    });

    // Invalidate outstanding password recovery tokens.

    await tx.passwordResetToken.updateMany({
      where: {
        userId,
        consumedAt: null,
      },

      data: {
        consumedAt: now,
      },
    });

    // Revoke all existing sessions.

    const revokedSessions = await tx.session.updateMany({
      where: {
        userId,
        revokedAt: null,
      },

      data: {
        revokedAt: now,
        revocationReason: "PASSWORD_CHANGED",
      },
    });

    // Revoke all associated refresh tokens.

    await tx.refreshToken.updateMany({
      where: {
        session: {
          userId,
        },

        revokedAt: null,
      },

      data: {
        revokedAt: now,
      },
    });

    return {
      success: true,
      revokedSessions: revokedSessions.count,
    };
  });
}
