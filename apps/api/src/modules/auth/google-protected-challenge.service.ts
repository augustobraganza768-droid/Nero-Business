
import { prisma } from "../../config/database.js";

import {
  createGoogleChallenge,
  type GoogleChallenge,
} from "./google-challenge.service.js";

import {
  assertRecentAuthentication,
} from "./recent-authentication.service.js";

export class GoogleProtectedChallengeError
  extends Error {
  constructor() {
    super("Unable to create protected Google challenge");

    this.name =
      "GoogleProtectedChallengeError";
  }
}

export interface GoogleProtectedChallengeInput {
  userId: string;
  sessionId: string;
  purpose: "LINK_ACCOUNT" | "REAUTHENTICATE";
}

export async function createProtectedGoogleChallenge(
  input: GoogleProtectedChallengeInput,
): Promise<GoogleChallenge> {
  const {
    userId,
    sessionId,
    purpose,
  } = input;

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      isActive: true,
      emailVerifiedAt: true,
      passwordHash: true,
    },
  });

  if (
    !user ||
    !user.isActive ||
    !user.emailVerifiedAt
  ) {
    throw new GoogleProtectedChallengeError();
  }

  if (purpose === "LINK_ACCOUNT") {
    if (!user.passwordHash) {
      throw new GoogleProtectedChallengeError();
    }

    await assertRecentAuthentication({
      userId,
      sessionId,
    });
  } else if (purpose === "REAUTHENTICATE") {
    const linkedIdentity =
      await prisma.externalIdentity.findFirst({
        where: {
          userId,
          provider: "GOOGLE",
        },
        select: {
          id: true,
        },
      });

    if (!linkedIdentity) {
      throw new GoogleProtectedChallengeError();
    }
  } else {
    throw new GoogleProtectedChallengeError();
  }

  return createGoogleChallenge({
    purpose,
    userId,
    sessionId,
  });
}
