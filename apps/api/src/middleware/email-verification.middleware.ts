
import type { RequestHandler } from "express";

import { prisma } from "../config/database.js";

import {
  sendError,
} from "../shared/http/response.js";

export const requireVerifiedEmail: RequestHandler =
  async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");

      const userId: unknown = res.locals.userId;

      if (
        typeof userId !== "string" ||
        userId.length === 0
      ) {
        sendError(
          res,
          401,
          "AUTHENTICATION_REQUIRED",
          "Authentication required",
        );

        return;
      }

      const user = await prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          isActive: true,
          emailVerifiedAt: true,
        },
      });

      if (!user || !user.isActive) {
        sendError(
          res,
          401,
          "ACCOUNT_UNAVAILABLE",
          "Account unavailable",
        );

        return;
      }

      if (!user.emailVerifiedAt) {
        sendError(
          res,
          403,
          "EMAIL_VERIFICATION_REQUIRED",
          "Please verify your email address",
        );

        return;
      }

      next();
    } catch (error: unknown) {
      next(error);
    }
  };

  