
import { prisma } from "../../config/database.js";

import type {
  GoogleIdentity,
} from "./google-token.service.js";

import {
  GoogleAccountConflictError,
  GoogleAccountUnavailableError,
} from "./google-account.service.js";

export async function linkGoogleIdentity(
  userId: string,
  identity: GoogleIdentity,
): Promise<{ success: true }> {
  if (
    !identity.emailVerified ||
    !identity.providerAccountId ||
    !identity.email
  ) {
    throw new GoogleAccountUnavailableError();
  }

  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: {
          id: userId,
        },
      });

      if (!user || !user.isActive) {
        throw new GoogleAccountUnavailableError();
      }

      if (
        user.email.toLowerCase() !==
        identity.email.toLowerCase()
      ) {
        throw new GoogleAccountConflictError();
      }

      const existingIdentity =
        await tx.externalIdentity.findUnique({
          where: {
            provider_providerAccountId: {
              provider: "GOOGLE",
              providerAccountId:
                identity.providerAccountId,
            },
          },
        });

      if (existingIdentity) {
        if (existingIdentity.userId !== userId) {
          throw new GoogleAccountConflictError();
        }

        return;
      }

      const existingProvider =
        await tx.externalIdentity.findUnique({
          where: {
            userId_provider: {
              userId,
              provider: "GOOGLE",
            },
          },
        });

      if (existingProvider) {
        throw new GoogleAccountConflictError();
      }

      await tx.externalIdentity.create({
        data: {
          userId,
          provider: "GOOGLE",
          providerAccountId:
            identity.providerAccountId,
          email: identity.email,
          emailVerified: true,
          displayName: identity.displayName,
          avatarUrl: identity.avatarUrl,
        },
      });
    });

    return {
      success: true,
    };
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new GoogleAccountConflictError();
    }

    throw error;
  }
}
