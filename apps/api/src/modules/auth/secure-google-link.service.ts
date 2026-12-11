
import { prisma } from "../../config/database.js";

import {
  verifyPassword,
} from "./password.service.js";

import {
  verifyGoogleCredential,
} from "./google-token.service.js";

import {
  RECENT_AUTHENTICATION_MAX_AGE_MS,
} from "./recent-authentication.service.js";

export class SecureGoogleLinkError extends Error {
  constructor() {
    super("Unable to link Google account");
    this.name = "SecureGoogleLinkError";
  }
}

export interface SecureGoogleLinkInput {
  userId: string;
  sessionId: string;
  password: string;
  credential: string;
  binding: string;
}

export async function securelyLinkGoogleAccount(
  input: SecureGoogleLinkInput,
): Promise<{
  linked: boolean;
  alreadyLinked: boolean;
  provider: "GOOGLE";
}> {
  const {
    userId,
    sessionId,
    password,
    credential,
    binding,
  } = input;

  if (
    typeof password !== "string" ||
    password.length === 0 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw new SecureGoogleLinkError();
  }

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      email: true,
      passwordHash: true,
      emailVerifiedAt: true,
      isActive: true,
    },
  });

  if (
    !user ||
    !user.isActive ||
    !user.emailVerifiedAt ||
    !user.passwordHash
  ) {
    throw new SecureGoogleLinkError();
  }

  const originalPasswordHash = user.passwordHash;

  const passwordMatches = await verifyPassword(
    password,
    originalPasswordHash,
  );

  if (!passwordMatches) {
    throw new SecureGoogleLinkError();
  }

  const identity = await verifyGoogleCredential(
    credential,
    binding,
    {
      purpose: "LINK_ACCOUNT",
      userId,
      sessionId,
    },
  );

  if (
    !identity.emailVerified ||
    identity.email !== user.email
  ) {
    throw new SecureGoogleLinkError();
  }

  try {
    return await prisma.$transaction(async (tx) => {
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
          email: true,
          passwordHash: true,
          emailVerifiedAt: true,
          isActive: true,
        },
      });

      if (
        !currentUser ||
        !currentUser.isActive ||
        !currentUser.emailVerifiedAt ||
        currentUser.passwordHash !== originalPasswordHash ||
        currentUser.email !== identity.email
      ) {
        throw new SecureGoogleLinkError();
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
        select: {
          createdAt: true,
          reauthenticatedAt: true,
        },
      });

      if (!session) {
        throw new SecureGoogleLinkError();
      }

      const lastAuthentication =
        session.reauthenticatedAt ??
        session.createdAt;

      const authenticationAge =
        now.getTime() -
        lastAuthentication.getTime();

      if (
        authenticationAge < 0 ||
        authenticationAge >
          RECENT_AUTHENTICATION_MAX_AGE_MS
      ) {
        throw new SecureGoogleLinkError();
      }

      const existingIdentity =
        await tx.externalIdentity.findFirst({
          where: {
            provider: "GOOGLE",
            providerAccountId:
              identity.providerAccountId,
          },
        });

      if (existingIdentity) {
        if (existingIdentity.userId !== userId) {
          throw new SecureGoogleLinkError();
        }

        return {
          linked: true,
          alreadyLinked: true,
          provider: "GOOGLE" as const,
        };
      }

      const existingGoogleAccount =
        await tx.externalIdentity.findFirst({
          where: {
            userId,
            provider: "GOOGLE",
          },
          select: {
            id: true,
          },
        });

      if (existingGoogleAccount) {
        throw new SecureGoogleLinkError();
      }

      await tx.externalIdentity.create({
        data: {
          userId,
          provider: "GOOGLE",

          providerAccountId:
            identity.providerAccountId,

          email: identity.email,

          emailVerified:
            identity.emailVerified,

          displayName:
            identity.displayName,

          avatarUrl:
            identity.avatarUrl,
        },
      });

      return {
        linked: true,
        alreadyLinked: false,
        provider: "GOOGLE" as const,
      };
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new SecureGoogleLinkError();
    }

    throw error;
  }
}
