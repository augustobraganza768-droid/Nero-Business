
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  authenticate,
} from "../../middleware/authentication.middleware.js";

import {
  sendError,
} from "../../shared/http/response.js";

import {
  verifyEmailController,
  resendVerificationController,
} from "./email-verification.controller.js";

export const emailVerificationRouter = Router();

const verificationRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  handler: (_req, res) => {
    sendError(
      res,
      429,
      "EMAIL_VERIFICATION_RATE_LIMIT",
      "Too many verification attempts",
    );
  },
});

const resendRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  handler: (_req, res) => {
    sendError(
      res,
      429,
      "EMAIL_RESEND_RATE_LIMIT",
      "Too many verification requests",
    );
  },
});

emailVerificationRouter.post(
  "/verify-email",
  verificationRateLimiter,
  verifyEmailController,
);

emailVerificationRouter.post(
  "/resend-verification",
  authenticate,
  resendRateLimiter,
  resendVerificationController,
);

