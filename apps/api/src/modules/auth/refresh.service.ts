
import { prisma } from "../../config/database.js";

import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from "./token.service.js";

import type {
  SessionTokens,
} from "./session.service.js";

type RotationResult =
  | {
      success: true;
      tokens: SessionTokens;
    }
  | {
      success: false;
      reason: "INVALID_TOKEN" | "TOKEN_REUSE";
    };

export async function rotateRefreshToken(
  refreshToken: string,
): Promise<SessionTokens> {
  if (!/^[a-f0-9]{128}$/.test(refreshToken)) {
    throw new Error("Invalid refresh token");
  }

  const tokenHash = hashRefreshToken(refreshToken);

  const result = await prisma.$transaction(
    async (tx): Promise<RotationResult> => {
      const reference =
        await tx.refreshToken.findUnique({
          where: { tokenHash },
          select: { sessionId: true },
        });

      if (!reference) {
        return {
          success: false,
          reason: "INVALID_TOKEN",
        };
      }

      // Lock the session before rotating tokens

      await tx.$queryRaw`
        SELECT id
        FROM sessions
        WHERE id = ${reference.sessionId}
        FOR UPDATE
      `;

      const storedToken =
        await tx.refreshToken.findUnique({
          where: { tokenHash },
          include: {
            session: {
              include: {
                user: {
                  select: {
                    id: true,
                    isActive: true,
                  },
                },
              },
            },
          },
        });

      if (!storedToken) {
        return {
          success: false,
          reason: "INVALID_TOKEN",
        };
      }

      const now = new Date();
      const session = storedToken.session;

      // Validate the session

      if (
        session.revokedAt ||
        session.expiresAt <= now ||
        !session.user.isActive
      ) {
        return {
          success: false,
          reason: "INVALID_TOKEN",
        };
      }

      // Detect refresh token reuse

      if (storedToken.consumedAt) {
        await tx.session.update({
          where: { id: session.id },
          data: {
            revokedAt: now,
            revocationReason: "REFRESH_TOKEN_REUSE",
          },
        });

        await tx.refreshToken.updateMany({
          where: {
            sessionId: session.id,
            revokedAt: null,
          },
          data: {
            revokedAt: now,
          },
        });

        return {
          success: false,
          reason: "TOKEN_REUSE",
        };
      }

      // Validate the refresh token

      if (
        storedToken.revokedAt ||
        storedToken.expiresAt <= now
      ) {
        return {
          success: false,
          reason: "INVALID_TOKEN",
        };
      }

      // Consume the previous token

      await tx.refreshToken.update({
        where: {
          id: storedToken.id,
        },
        data: {
          consumedAt: now,
        },
      });

      // Generate the replacement token

      const newRefreshToken =
        generateRefreshToken();

      await tx.refreshToken.create({
        data: {
          sessionId: session.id,
          tokenHash: hashRefreshToken(
            newRefreshToken,
          ),
          expiresAt: session.expiresAt,
        },
      });

      // Update session activity

      await tx.session.update({
        where: {
          id: session.id,
        },
        data: {
          lastActivityAt: now,
        },
      });

      // Generate a new access token

      const accessToken =
        await generateAccessToken(
          session.userId,
          session.id,
        );

      return {
        success: true,
        tokens: {
          sessionId: session.id,
          accessToken,
          refreshToken: newRefreshToken,
          expiresAt: session.expiresAt,
        },
      };
    },
    {
      isolationLevel: "ReadCommitted",
    },
  );

  // Throw outside the transaction so that
  // security revocations remain committed.

  if (!result.success) {
    throw new Error(
      result.reason === "TOKEN_REUSE"
        ? "Refresh token reuse detected"
        : "Invalid refresh token",
    );
  }

  return result.tokens;
}
