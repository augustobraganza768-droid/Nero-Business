
import { prisma } from "../../config/database.js";

import {
  verifyGoogleCredential,
} from "./google-token.service.js";

import {
  RECENT_AUTHENTICATION_MAX_AGE_MS,
} from "./recent-authentication.service.js";

export class GoogleReauthenticationError
  extends Error {
  constructor() {
    super("Unable to verify Google identity");

    this.name =
      "GoogleReauthenticationError";
  }
}

export interface GoogleReauthenticationInput {
  userId: string;
  sessionId: string;
  credential: string;
  binding: string;
}

export async function reauthenticateWithGoogle(
  input: GoogleReauthenticationInput,
): Promise<{
  success: boolean;
  reauthenticatedAt: Date;
  validUntil: Date;
}> {
  const {
    userId,
    sessionId,
    credential,
    binding,
  } = input;

  const identity = await verifyGoogleCredential(
    credential,
    binding,
    {
      purpose: "REAUTHENTICATE",
      userId,
      sessionId,
    },
  );

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id
      FROM users
      WHERE id = ${userId}
      FOR UPDATE
    `;

    const user = await tx.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        isActive: true,
        emailVerifiedAt: true,
      },
    });

    if (
      !user ||
      !user.isActive ||
      !user.emailVerifiedAt
    ) {
      throw new GoogleReauthenticationError();
    }

    const linkedIdentity =
      await tx.externalIdentity.findFirst({
        where: {
          userId,
          provider: "GOOGLE",
          providerAccountId:
            identity.providerAccountId,
        },
        select: {
          id: true,
        },
      });

    if (
      !linkedIdentity ||
      !identity.emailVerified
    ) {
      throw new GoogleReauthenticationError();
    }

    await tx.$queryRaw`
      SELECT id
      FROM sessions
      WHERE id = ${sessionId}
      AND "userId" = ${userId}
      FOR UPDATE
    `;

    const now = new Date();

    const updatedSession =
      await tx.session.updateMany({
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
      throw new GoogleReauthenticationError();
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
