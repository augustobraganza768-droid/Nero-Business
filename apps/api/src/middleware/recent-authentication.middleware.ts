
import type { RequestHandler } from "express";

import {
  assertRecentAuthentication,
  RecentAuthenticationRequiredError,
} from "../modules/auth/recent-authentication.service.js";

import {
  sendError,
} from "../shared/http/response.js";

export const requireRecentAuthentication: RequestHandler =
  async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");

      const userId: unknown = res.locals.userId;
      const sessionId: unknown = res.locals.sessionId;

      if (
        typeof userId !== "string" ||
        typeof sessionId !== "string"
      ) {
        sendError(
          res,
          401,
          "AUTHENTICATION_REQUIRED",
          "Authentication required",
        );

        return;
      }

      await assertRecentAuthentication({
        userId,
        sessionId,
      });

      next();
    } catch (error: unknown) {
      if (
        error instanceof
        RecentAuthenticationRequiredError
      ) {
        sendError(
          res,
          403,
          "RECENT_AUTHENTICATION_REQUIRED",
          "Please authenticate again to continue",
        );

        return;
      }

      next(error);
    }
  };
