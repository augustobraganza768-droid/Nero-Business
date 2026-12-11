
import {
  randomBytes,
  createHash,
} from "node:crypto";

import { prisma } from "../../config/database.js";

const TOKEN_EXPIRATION_MS =
  30 * 60 * 1000;

const TOKEN_PATTERN =
  /^[a-f0-9]{64}$/;

function hashToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

export class EmailVerificationError extends Error {
  constructor() {
    super("Invalid or expired verification token");
    this.name = "EmailVerificationError";
  }
}

export async function createEmailVerificationToken(
  userId: string,
) {
  const token = randomBytes(32).toString("hex");

  const expiresAt = new Date(
    Date.now() + TOKEN_EXPIRATION_MS,
  );

  return prisma.$transaction(async (tx) => {

    await tx.$queryRaw`
      SELECT id FROM users
      WHERE id = ${userId}
      FOR UPDATE
    `;

    const user = await tx.user.findUnique({
      where: { id: userId },
    });

    if (
      !user ||
      !user.isActive ||
      user.emailVerifiedAt
    ) {
      throw new EmailVerificationError();
    }

    await tx.emailVerificationToken.updateMany({
      where: {
        userId,
        consumedAt: null,
      },
      data: {
        consumedAt: new Date(),
      },
    });

    await tx.emailVerificationToken.create({
      data: {
        userId,
        email: user.email,
        tokenHash: hashToken(token),
        expiresAt,
      },
    });

    return {
      token,
      email: user.email,
      expiresAt,
    };
  });
}

export async function verifyEmailToken(
  token: string,
): Promise<{ success: true }> {

  if (
    typeof token !== "string" ||
    !TOKEN_PATTERN.test(token)
  ) {
    throw new EmailVerificationError();
  }

  const tokenHash = hashToken(token);

  await prisma.$transaction(async (tx) => {

    const reference =
      await tx.emailVerificationToken.findUnique({
        where: { tokenHash },
      });

    if (!reference) {
      throw new EmailVerificationError();
    }

    await tx.$queryRaw`
      SELECT id FROM users
      WHERE id = ${reference.userId}
      FOR UPDATE
    `;

    const verification =
      await tx.emailVerificationToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });

    const now = new Date();

    if (
      !verification ||
      verification.consumedAt ||
      verification.expiresAt <= now ||
      !verification.user.isActive ||
      verification.user.emailVerifiedAt ||
      verification.email !== verification.user.email
    ) {
      throw new EmailVerificationError();
    }

    const consumed =
      await tx.emailVerificationToken.updateMany({
        where: {
          id: verification.id,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          consumedAt: now,
        },
      });

    if (consumed.count !== 1) {
      throw new EmailVerificationError();
    }

    await tx.user.update({
      where: {
        id: verification.userId,
      },
      data: {
        emailVerifiedAt: now,
      },
    });

    await tx.emailVerificationToken.updateMany({
      where: {
        userId: verification.userId,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });
  });

  return { success: true };
}

export async function cleanupEmailVerificationTokens():
  Promise<number> {

  const result =
    await prisma.emailVerificationToken.deleteMany({
      where: {
        expiresAt: {
          lte: new Date(),
        },
      },
    });

  return result.count;
}
