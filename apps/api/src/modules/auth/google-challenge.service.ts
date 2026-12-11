
import {
  randomBytes,
  createHash,
} from "node:crypto";

import { prisma } from "../../config/database.js";

export const GOOGLE_CHALLENGE_EXPIRATION_MS =
  5 * 60 * 1000;

export type GoogleChallengePurpose =
  | "LOGIN"
  | "LINK_ACCOUNT"
  | "REAUTHENTICATE";

export type GoogleChallengeContext =
  | {
      purpose: "LOGIN";
      userId?: never;
      sessionId?: never;
    }
  | {
      purpose: "LINK_ACCOUNT" | "REAUTHENTICATE";
      userId: string;
      sessionId: string;
    };

export interface GoogleChallenge {
  nonce: string;
  binding: string;
  expiresAt: Date;
}

export class GoogleChallengeError extends Error {
  constructor() {
    super("Invalid Google authentication challenge");
    this.name = "GoogleChallengeError";
  }
}

function hashValue(value: string): string {
  return createHash("sha256")
    .update(value)
    .digest("hex");
}

function isValidChallengeValue(
  value: string,
): boolean {
  return /^[a-f0-9]{64}$/.test(value);
}

function validateContext(
  context: GoogleChallengeContext,
): void {
  if (context.purpose === "LOGIN") {
    if (context.userId || context.sessionId) {
      throw new GoogleChallengeError();
    }

    return;
  }

  if (
    context.purpose !== "LINK_ACCOUNT" &&
    context.purpose !== "REAUTHENTICATE"
  ) {
    throw new GoogleChallengeError();
  }

  if (!context.userId || !context.sessionId) {
    throw new GoogleChallengeError();
  }
}

async function assertActiveContext(
  context: GoogleChallengeContext,
): Promise<void> {
  validateContext(context);

  if (context.purpose === "LOGIN") {
    return;
  }

  const session = await prisma.session.findFirst({
    where: {
      id: context.sessionId,
      userId: context.userId,
      revokedAt: null,
      expiresAt: {
        gt: new Date(),
      },
      user: {
        isActive: true,
        emailVerifiedAt: {
          not: null,
        },
      },
    },
    select: {
      id: true,
    },
  });

  if (!session) {
    throw new GoogleChallengeError();
  }
}

export async function createGoogleChallenge(
  context: GoogleChallengeContext = {
    purpose: "LOGIN",
  },
): Promise<GoogleChallenge> {
  await assertActiveContext(context);

  const nonce = randomBytes(32).toString("hex");

  const binding = randomBytes(32).toString("hex");

  const expiresAt = new Date(
    Date.now() + GOOGLE_CHALLENGE_EXPIRATION_MS,
  );

  await prisma.googleAuthChallenge.create({
    data: {
      nonceHash: hashValue(nonce),
      bindingHash: hashValue(binding),
      purpose: context.purpose,
      userId: context.userId ?? null,
      sessionId: context.sessionId ?? null,
      expiresAt,
    },
  });

  return {
    nonce,
    binding,
    expiresAt,
  };
}

export async function consumeGoogleChallenge(
  nonce: string,
  binding: string,
  context: GoogleChallengeContext = {
    purpose: "LOGIN",
  },
): Promise<boolean> {
  if (
    !isValidChallengeValue(nonce) ||
    !isValidChallengeValue(binding)
  ) {
    return false;
  }

  try {
    await assertActiveContext(context);
  } catch (error: unknown) {
    if (error instanceof GoogleChallengeError) {
      return false;
    }

    throw error;
  }

  const now = new Date();

  const result =
    await prisma.googleAuthChallenge.updateMany({
      where: {
        nonceHash: hashValue(nonce),
        bindingHash: hashValue(binding),
        purpose: context.purpose,
        userId: context.userId ?? null,
        sessionId: context.sessionId ?? null,
        consumedAt: null,
        expiresAt: {
          gt: now,
        },
      },
      data: {
        consumedAt: now,
      },
    });

  return result.count === 1;
}

export async function cleanupGoogleChallenges():
  Promise<number> {
  const result =
    await prisma.googleAuthChallenge.deleteMany({
      where: {
        expiresAt: {
          lte: new Date(),
        },
      },
    });

  return result.count;
}
