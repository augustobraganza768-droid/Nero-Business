
import { prisma } from "../../config/database.js";

import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  getRefreshTokenExpiration,
} from "./token.service.js";

export interface CreateSessionInput {
  userId: string;
  ipAddress?: string;
  userAgent?: string;
  expectedPasswordHash?: string;
}

export interface SessionTokens {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export class SessionCredentialsChangedError extends Error {
  constructor() {
    super("Session credentials are no longer valid");
    this.name = "SessionCredentialsChangedError";
  }
}

// Create a new session securely.

export async function createSession(
  input: CreateSessionInput,
): Promise<SessionTokens> {
  const refreshToken = generateRefreshToken();

  const tokenHash = hashRefreshToken(refreshToken);

  return prisma.$transaction(async (tx) => {
    // Serialize session creation with password changes
    // and global session revocation.

    await tx.$queryRaw`
      SELECT id
      FROM users
      WHERE id = ${input.userId}
      FOR UPDATE
    `;

    const user = await tx.user.findUnique({
      where: {
        id: input.userId,
      },
      select: {
        id: true,
        isActive: true,
        passwordHash: true,
      },
    });

    if (!user || !user.isActive) {
      throw new SessionCredentialsChangedError();
    }

    if (
      input.expectedPasswordHash !== undefined &&
      user.passwordHash !== input.expectedPasswordHash
    ) {
      throw new SessionCredentialsChangedError();
    }

    const expiresAt = getRefreshTokenExpiration();

    const session = await tx.session.create({
      data: {
        userId: user.id,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        expiresAt,

        refreshTokens: {
          create: {
            tokenHash,
            expiresAt,
          },
        },
      },
    });

    const accessToken = await generateAccessToken(
      user.id,
      session.id,
    );

    return {
      sessionId: session.id,
      accessToken,
      refreshToken,
      expiresAt,
    };
  }, {
    isolationLevel: "ReadCommitted",
  });
}

// Find an active session.

export async function getActiveSession(
  sessionId: string,
  userId: string,
) {
  return prisma.session.findFirst({
    where: {
      id: sessionId,
      userId,
      revokedAt: null,
      expiresAt: {
        gt: new Date(),
      },
      user: {
        isActive: true,
      },
    },
  });
}

// List all active sessions.

export async function listActiveSessions(
  userId: string,
) {
  return prisma.session.findMany({
    where: {
      userId,
      revokedAt: null,
      expiresAt: {
        gt: new Date(),
      },
      user: {
        isActive: true,
      },
    },
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      expiresAt: true,
      lastActivityAt: true,
    },
    orderBy: {
      lastActivityAt: "desc",
    },
  });
}

// Revoke a specific session.

export async function revokeSession(
  sessionId: string,
  userId: string,
  reason = "USER_LOGOUT",
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const now = new Date();

    const result = await tx.session.updateMany({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
        revocationReason: reason,
      },
    });

    if (result.count === 0) {
      return false;
    }

    await tx.refreshToken.updateMany({
      where: {
        sessionId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
      },
    });

    return true;
  });
}

// Revoke all user sessions.

export async function revokeAllSessions(
  userId: string,
  reason = "USER_LOGOUT_ALL",
): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id
      FROM users
      WHERE id = ${userId}
      FOR UPDATE
    `;

    const now = new Date();

    const sessions = await tx.session.findMany({
      where: {
        userId,
        revokedAt: null,
      },
      select: {
        id: true,
      },
    });

    const sessionIds = sessions.map(
      (session) => session.id,
    );

    if (sessionIds.length === 0) {
      return 0;
    }

    const result = await tx.session.updateMany({
      where: {
        id: {
          in: sessionIds,
        },
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
        revocationReason: reason,
      },
    });

    await tx.refreshToken.updateMany({
      where: {
        sessionId: {
          in: sessionIds,
        },
        revokedAt: null,
      },
      data: {
        revokedAt: now,
      },
    });

    return result.count;
  }, {
    isolationLevel: "ReadCommitted",
  });
}
