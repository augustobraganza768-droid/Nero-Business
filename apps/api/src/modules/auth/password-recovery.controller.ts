
import type { RequestHandler } from "express";
import { z } from "zod";

import {
  resetPassword,
  PasswordRecoveryError,
} from "./password-recovery.service.js";

import {
  sendPasswordRecoveryEmail,
} from "./password-recovery-delivery.service.js";

import {
  sendSuccess,
} from "../../shared/http/response.js";

import {
  AppError,
} from "../../shared/http/app-error.js";

const forgotPasswordSchema = z.object({
  email: z.string()
    .trim()
    .email()
    .max(254)
    .toLowerCase(),
}).strict();

const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),

  password: z.string()
    .refine(
      (value) => [...value].length >= 12,
      "Password must contain at least 12 characters",
    )
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password exceeds maximum allowed size",
    ),
}).strict();

export const forgotPasswordController: RequestHandler =
  async (req, res, next) => {
    try {
      const { email } = forgotPasswordSchema.parse(
        req.body,
      );

      try {
        await sendPasswordRecoveryEmail(email);
      } catch {
        console.error(
          "Password recovery email delivery failed",
        );
      }

      res.setHeader("Cache-Control", "no-store");

      sendSuccess(
        res,
        { accepted: true },
        "If an eligible account exists, a recovery email will be sent",
        202,
      );
    } catch (error: unknown) {
      next(error);
    }
  };

export const resetPasswordController: RequestHandler =
  async (req, res, next) => {
    try {
      const { token, password } =
        resetPasswordSchema.parse(req.body);

      await resetPassword(token, password);

      res.setHeader("Cache-Control", "no-store");

      sendSuccess(
        res,
        { passwordReset: true },
        "Password reset successfully",
      );
    } catch (error: unknown) {
      if (error instanceof PasswordRecoveryError) {
        next(
          new AppError(
            400,
            "INVALID_RECOVERY_TOKEN",
            "Invalid or expired password recovery token",
          ),
        );

        return;
      }

      next(error);
    }
  };
