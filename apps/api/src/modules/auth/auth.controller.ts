
import type {
  RequestHandler,
  Response,
} from "express";

import { z } from "zod";

import { prisma } from "../../config/database.js";

import {
  sendSuccess,
  sendNoContent,
} from "../../shared/http/response.js";

import {
  AppError,
} from "../../shared/http/app-error.js";

import {
  registerUser,
} from "./registration.service.js";

import {
  loginUser,
} from "./login.service.js";

import {
  rotateRefreshToken,
} from "./refresh.service.js";

import {
  logoutUser,
  logoutAllDevices,
  logoutDevice,
  getUserDevices,
} from "./logout.service.js";

import {
  setRefreshTokenCookie,
  getRefreshTokenCookie,
  clearRefreshTokenCookie,
} from "./cookie.service.js";

import type {
  SessionTokens,
} from "./session.service.js";

// Request validation

const sessionParamsSchema = z.object({
  id: z.string().uuid(),
});

// Authentication context

function getAuthContext(res: Response) {
  const userId: unknown = res.locals.userId;
  const sessionId: unknown = res.locals.sessionId;

  if (
    typeof userId !== "string" ||
    !userId ||
    typeof sessionId !== "string" ||
    !sessionId
  ) {
    throw new AppError(
      401,
      "UNAUTHENTICATED",
      "Authentication is required",
    );
  }

  return {
    userId,
    sessionId,
  };
}

// Public token response

function getPublicTokens(tokens: SessionTokens) {
  return {
    sessionId: tokens.sessionId,
    accessToken: tokens.accessToken,
    expiresAt: tokens.expiresAt,
  };
}

// Register controller

export const registerController: RequestHandler =
  async (req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");

      const user = await registerUser(req.body);

      sendSuccess(
        res,
        { user },
        "User registered successfully",
        201,
      );

    } catch (error) {
      next(error);
    }
  };

// Login controller

export const loginController: RequestHandler =
  async (req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");

      const result = await loginUser(
        req.body,
        {
          ipAddress: req.ip,
          userAgent: req
            .get("user-agent")
            ?.slice(0, 512),
        },
      );

      setRefreshTokenCookie(
        res,
        result.tokens.refreshToken,
        result.tokens.expiresAt,
      );

      sendSuccess(
        res,
        {
          user: result.user,
          tokens: getPublicTokens(result.tokens),
        },
        "Login successful",
      );

    } catch (error) {
      next(error);
    }
  };

// Refresh controller

export const refreshController: RequestHandler =
  async (req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");

      const refreshToken =
        getRefreshTokenCookie(req);

      if (!refreshToken) {
        clearRefreshTokenCookie(res);

        throw new AppError(
          401,
          "INVALID_REFRESH_TOKEN",
          "Invalid or expired refresh token",
        );
      }

      const tokens =
        await rotateRefreshToken(refreshToken);

      setRefreshTokenCookie(
        res,
        tokens.refreshToken,
        tokens.expiresAt,
      );

      sendSuccess(
        res,
        {
          tokens: getPublicTokens(tokens),
        },
        "Tokens refreshed successfully",
      );

    } catch (error) {
      if (
        error instanceof Error &&
        (
          error.message === "Invalid refresh token" ||
          error.message === "Refresh token reuse detected"
        )
      ) {
        clearRefreshTokenCookie(res);

        next(
          new AppError(
            401,
            "INVALID_REFRESH_TOKEN",
            "Invalid or expired refresh token",
          ),
        );

        return;
      }

      next(error);
    }
  };

// Logout controller

export const logoutController: RequestHandler =
  async (_req, res, next) => {
    try {
      const { userId, sessionId } =
        getAuthContext(res);

      await logoutUser(userId, sessionId);

      clearRefreshTokenCookie(res);

      sendNoContent(res);

    } catch (error) {
      next(error);
    }
  };

// Global logout controller

export const logoutAllController: RequestHandler =
  async (_req, res, next) => {
    try {
      const { userId } = getAuthContext(res);

      const result =
        await logoutAllDevices(userId);

      clearRefreshTokenCookie(res);

      sendSuccess(
        res,
        {
          revokedSessions: result.revokedSessions,
        },
        "All sessions revoked successfully",
      );

    } catch (error) {
      next(error);
    }
  };

// Current user controller

export const meController: RequestHandler =
  async (_req, res, next) => {
    try {
      const { userId } = getAuthContext(res);

      const user = await prisma.user.findFirst({
        where: {
          id: userId,
          isActive: true,
        },

        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          avatarUrl: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!user) {
        throw new AppError(
          401,
          "UNAUTHENTICATED",
          "Authentication is required",
        );
      }

      sendSuccess(
        res,
        { user },
        "User profile retrieved successfully",
      );

    } catch (error) {
      next(error);
    }
  };

// Active sessions controller

export const sessionsController: RequestHandler =
  async (_req, res, next) => {
    try {
      const { userId, sessionId } =
        getAuthContext(res);

      const sessions = await getUserDevices(
        userId,
        sessionId,
      );

      sendSuccess(
        res,
        { sessions },
        "Active sessions retrieved successfully",
      );

    } catch (error) {
      next(error);
    }
  };

// Remote session revocation controller

export const revokeSessionController: RequestHandler =
  async (req, res, next) => {
    try {
      const { userId, sessionId } =
        getAuthContext(res);

      const { id } =
        sessionParamsSchema.parse(req.params);

      await logoutDevice(userId, id);

      if (id === sessionId) {
        clearRefreshTokenCookie(res);
      }

      sendNoContent(res);

    } catch (error) {
      next(error);
    }
  };
