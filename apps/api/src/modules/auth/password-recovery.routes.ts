
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  forgotPasswordController,
  resetPasswordController,
} from "./password-recovery.controller.js";

import {
  sendError,
} from "../../shared/http/response.js";

export const passwordRecoveryRouter = Router();

const forgotPasswordRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  handler: (_req, res) => {
    res.setHeader("Cache-Control", "no-store");

    sendError(
      res,
      429,
      "PASSWORD_RECOVERY_RATE_LIMIT",
      "Too many recovery requests. Try again later.",
    );
  },
});

const resetPasswordRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  handler: (_req, res) => {
    res.setHeader("Cache-Control", "no-store");

    sendError(
      res,
      429,
      "PASSWORD_RESET_RATE_LIMIT",
      "Too many password reset attempts.",
    );
  },
});

passwordRecoveryRouter.post(
  "/forgot-password",
  forgotPasswordRateLimiter,
  forgotPasswordController,
);

passwordRecoveryRouter.post(
  "/reset-password",
  resetPasswordRateLimiter,
  resetPasswordController,
);
