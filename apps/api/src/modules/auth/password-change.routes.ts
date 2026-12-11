
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  requireVerifiedEmail,
} from "../../middleware/email-verification.middleware.js";

import {
  changePasswordController,
} from "./password-change.controller.js";

import {
  sendError,
} from "../../shared/http/response.js";

export const passwordChangeRouter = Router();

const passwordChangeRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  keyGenerator: (_req, res) => {
    return `password-change:${String(res.locals.userId)}`;
  },

  handler: (_req, res) => {
    res.setHeader("Cache-Control", "no-store");

    sendError(
      res,
      429,
      "PASSWORD_CHANGE_RATE_LIMIT",
      "Too many password change attempts. Try again later",
    );
  },
});

passwordChangeRouter.post(
  "/change-password",
  requireVerifiedEmail,
  passwordChangeRateLimiter,
  changePasswordController,
);

