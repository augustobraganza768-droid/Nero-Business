
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  requireVerifiedEmail,
} from "../../middleware/email-verification.middleware.js";

import {
  requireRecentAuthentication,
} from "../../middleware/recent-authentication.middleware.js";

import {
  googleLinkChallengeController,
  googleLinkController,
} from "./google-protected.controller.js";

import {
  sendError,
} from "../../shared/http/response.js";

export const googleProtectedRouter = Router();

const googleChallengeRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 10,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  keyGenerator: (_req, res) => {
    return `google-link-challenge:${String(res.locals.userId)}`;
  },

  handler: (_req, res) => {
    res.setHeader("Cache-Control", "no-store");

    sendError(
      res,
      429,
      "GOOGLE_CHALLENGE_RATE_LIMIT",
      "Too many Google challenge requests",
    );
  },
});

const googleLinkRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  keyGenerator: (_req, res) => {
    return `google-link:${String(res.locals.userId)}`;
  },

  handler: (_req, res) => {
    res.setHeader("Cache-Control", "no-store");

    sendError(
      res,
      429,
      "GOOGLE_LINK_RATE_LIMIT",
      "Too many Google linking attempts",
    );
  },
});

googleProtectedRouter.post(
  "/google/link/challenge",
  requireVerifiedEmail,
  requireRecentAuthentication,
  googleChallengeRateLimiter,
  googleLinkChallengeController,
);

googleProtectedRouter.post(
  "/google/link",
  requireVerifiedEmail,
  requireRecentAuthentication,
  googleLinkRateLimiter,
  googleLinkController,
);
