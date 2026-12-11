
import { z } from "zod";

import { prisma } from "../../config/database.js";

import {
  verifyPassword,
} from "./password.service.js";

import {
  RECENT_AUTHENTICATION_MAX_AGE_MS,
} from "./recent-authentication.service.js";

export const reauthenticationSchema = z.object({
  password: z.string()
    .min(1)
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password exceeds maximum allowed size",
    ),
}).strict();

export class ReauthenticationError extends Error {
  constructor() {
    super("Unable to verify identity");
    this.name = "ReauthenticationError";
  }
}

export async function reauthenticateUser(
  userId: string,
  sessionId: string,
  input: unknown,
): Promise<{
  success: boolean;
  reauthenticatedAt: Date;
  validUntil: Date;
}> {
  const { password } =
    reauthenticationSchema.parse(input);

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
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
    throw new ReauthenticationError();
  }

  const originalPasswordHash = user.passwordHash;

  const passwordMatches = await verifyPassword(
    password,
    originalPasswordHash,
  );

  if (!passwordMatches) {
    throw new ReauthenticationError();
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id
      FROM users
      WHERE id = ${userId}
      FOR UPDATE
    `;

    const currentUser = await tx.user.findUnique({
      where: {
        id: userId,
      },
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
      currentUser.passwordHash !== originalPasswordHash
    ) {
      throw new ReauthenticationError();
    }

    await tx.$queryRaw`
      SELECT id
      FROM sessions
      WHERE id = ${sessionId}
      AND "userId" = ${userId}
      FOR UPDATE
    `;

    const now = new Date();

    const updatedSession = await tx.session.updateMany({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        expiresAt: {
          gt: now,
        },
      },
      data: {
        reauthenticatedAt: now,
      },
    });

    if (updatedSession.count !== 1) {
      throw new ReauthenticationError();
    }

    return {
      success: true,

      reauthenticatedAt: now,

      validUntil: new Date(
        now.getTime() +
          RECENT_AUTHENTICATION_MAX_AGE_MS,
      ),
    };
  });
}
