
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  requireVerifiedEmail,
} from "../../middleware/email-verification.middleware.js";

import {
  reauthenticationController,
} from "./reauthentication.controller.js";

import {
  sendError,
} from "../../shared/http/response.js";

export const reauthenticationRouter = Router();

const reauthenticationRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  skipSuccessfulRequests: true,

  keyGenerator: (_req, res) => {
    return `reauthentication:${String(res.locals.userId)}`;
  },

  handler: (_req, res) => {
    res.setHeader("Cache-Control", "no-store");

    sendError(
      res,
      429,
      "REAUTHENTICATION_RATE_LIMIT",
      "Too many verification attempts. Try again later",
    );
  },
});

reauthenticationRouter.post(
  "/reauthenticate",
  requireVerifiedEmail,
  reauthenticationRateLimiter,
  reauthenticationController,
);
