
import type { RequestHandler } from "express";

import {
  reauthenticateUser,
  ReauthenticationError,
} from "./reauthentication.service.js";

import {
  sendSuccess,
} from "../../shared/http/response.js";

import {
  AppError,
} from "../../shared/http/app-error.js";

export const reauthenticationController: RequestHandler =
  async (req, res, next) => {
    try {
      const userId: unknown = res.locals.userId;
      const sessionId: unknown = res.locals.sessionId;

      if (
        typeof userId !== "string" ||
        typeof sessionId !== "string"
      ) {
        throw new AppError(
          401,
          "AUTHENTICATION_REQUIRED",
          "Authentication required",
        );
      }

      const result = await reauthenticateUser(
        userId,
        sessionId,
        req.body,
      );

      res.setHeader("Cache-Control", "no-store");

      sendSuccess(
        res,
        {
          reauthenticated: result.success,
          reauthenticatedAt: result.reauthenticatedAt,
          validUntil: result.validUntil,
        },
        "Identity verified successfully",
      );
    } catch (error: unknown) {
      if (error instanceof ReauthenticationError) {
        next(
          new AppError(
            403,
            "REAUTHENTICATION_FAILED",
            "Unable to verify identity",
          ),
        );

        return;
      }

      next(error);
    }
  };
