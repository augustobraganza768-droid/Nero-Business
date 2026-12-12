
import { prisma } from "../../config/database.js";

import type {
  GoogleIdentity,
} from "./google-token.service.js";

import {
  createSession,
} from "./session.service.js";

export class GoogleAccountConflictError extends Error {
  constructor() {
    super("Unable to connect Google account");
    this.name = "GoogleAccountConflictError";
  }
}

export class GoogleAccountUnavailableError extends Error {
  constructor() {
    super("Google account unavailable");
    this.name = "GoogleAccountUnavailableError";
  }
}

interface GoogleLoginMetadata {
  ipAddress?: string;
  userAgent?: string;
}

const publicUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  isActive: true,
} as const;

function isUniqueConstraintError(
  error: unknown,
): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function loginWithGoogleIdentity(
  identity: GoogleIdentity,
  metadata: GoogleLoginMetadata = {},
) {
  if (
    !identity.emailVerified ||
    !identity.providerAccountId ||
    !identity.email
  ) {
    throw new GoogleAccountUnavailableError();
  }

  const user = await prisma
    .$transaction(async (tx) => {
      const existingIdentity =
        await tx.externalIdentity.findUnique({
          where: {
            provider_providerAccountId: {
              provider: "GOOGLE",
              providerAccountId:
                identity.providerAccountId,
            },
          },
          include: {
            user: {
              select: publicUserSelect,
            },
          },
        });

      if (existingIdentity) {
        if (!existingIdentity.user.isActive) {
          throw new GoogleAccountUnavailableError();
        }

        await tx.externalIdentity.update({
          where: {
            id: existingIdentity.id,
          },
          data: {
            email: identity.email,
            emailVerified: true,
            displayName: identity.displayName,
            avatarUrl: identity.avatarUrl,
            lastLoginAt: new Date(),
          },
        });

        return existingIdentity.user;
      }

      const existingUser =
        await tx.user.findUnique({
          where: {
            email: identity.email,
          },
          select: {
            id: true,
          },
        });

      if (existingUser) {
        throw new GoogleAccountConflictError();
      }

      return tx.user.create({
        data: {
          email: identity.email,
          firstName: identity.firstName,
          lastName: identity.lastName,
          avatarUrl: identity.avatarUrl,
          passwordHash: null,
          emailVerifiedAt: identity.email.toLowerCase().endsWith("@gmail.com") ? new Date() : null,
          isActive: true,

          externalIdentities: {
            create: {
              provider: "GOOGLE",
              providerAccountId:
                identity.providerAccountId,
              email: identity.email,
              emailVerified: true,
              displayName: identity.displayName,
              avatarUrl: identity.avatarUrl,
              lastLoginAt: new Date(),
            },
          },
        },
        select: publicUserSelect,
      });
    })
    .catch((error: unknown) => {
      if (isUniqueConstraintError(error)) {
        throw new GoogleAccountConflictError();
      }

      throw error;
    });

  const tokens = await createSession({
    userId: user.id,
    ipAddress: metadata.ipAddress,
    userAgent: metadata.userAgent,
  });

  return {
    user,
    tokens,
  };
}
