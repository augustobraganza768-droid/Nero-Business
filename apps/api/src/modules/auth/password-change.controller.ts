
import type { RequestHandler } from "express";

import {
  changePassword,
  PasswordChangeError,
  PasswordReuseError,
} from "./password-change.service.js";

import {
  sendPasswordChangedNotification,
} from "./password-change-delivery.service.js";

import {
  clearRefreshTokenCookie,
} from "./cookie.service.js";

import {
  sendSuccess,
} from "../../shared/http/response.js";

import {
  AppError,
} from "../../shared/http/app-error.js";

export const changePasswordController: RequestHandler =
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

      const result = await changePassword(
        userId,
        sessionId,
        req.body,
      );

      clearRefreshTokenCookie(res);

      try {
        await sendPasswordChangedNotification(userId);
      } catch {
        console.error(
          "[ACCOUNT SECURITY] Password change notification failed",
        );
      }

      res.setHeader("Cache-Control", "no-store");

      sendSuccess(
        res,
        {
          passwordChanged: true,
          revokedSessions: result.revokedSessions,
          reauthenticationRequired: true,
        },
        "Password changed successfully",
      );
    } catch (error: unknown) {
      if (error instanceof PasswordChangeError) {
        next(
          new AppError(
            400,
            "PASSWORD_CHANGE_FAILED",
            "Unable to change password",
          ),
        );

        return;
      }

      if (error instanceof PasswordReuseError) {
        next(
          new AppError(
            400,
            "PASSWORD_REUSE_NOT_ALLOWED",
            "New password must differ from current password",
          ),
        );

        return;
      }

      next(error);
    }
  };
