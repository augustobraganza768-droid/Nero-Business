
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  googleChallengeController,
  googleLoginController,
} from "./google.controller.js";

import {
  sendError,
} from "../../shared/http/response.js";

export const googleRouter = Router();

const challengeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  handler: (_req, res) => {
    sendError(
      res,
      429,
      "GOOGLE_CHALLENGE_RATE_LIMIT",
      "Too many authentication requests",
    );
  },
});

const googleLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  handler: (_req, res) => {
    sendError(
      res,
      429,
      "GOOGLE_LOGIN_RATE_LIMIT",
      "Too many authentication attempts",
    );
  },
});

googleRouter.post(
  "/challenge",
  challengeLimiter,
  googleChallengeController,
);

googleRouter.post(
  "/login",
  googleLoginLimiter,
  googleLoginController,
);
