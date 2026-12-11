
import { rateLimit } from "express-rate-limit";

import {
  sendError,
} from "../shared/http/response.js";

interface RateLimitConfig {
  windowMs: number;
  limit: number;
  code: string;
  message: string;
  skipSuccessfulRequests?: boolean;
}

function createRateLimiter(
  config: RateLimitConfig,
) {
  return rateLimit({
    windowMs: config.windowMs,
    limit: config.limit,

    standardHeaders: "draft-8",
    legacyHeaders: false,

    skipSuccessfulRequests:
      config.skipSuccessfulRequests ?? false,

    handler: (_req, res) => {
      res.setHeader(
        "Cache-Control",
        "no-store",
      );

      sendError(
        res,
        429,
        config.code,
        config.message,
      );
    },
  });
}

// General API protection

export const apiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  code: "RATE_LIMIT_EXCEEDED",
  message: "Too many requests. Please try again later.",
});

// Registration protection

export const registerRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  code: "REGISTRATION_RATE_LIMIT",
  message: "Too many registration attempts. Please try again later.",
});

// Login brute force protection

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  code: "LOGIN_RATE_LIMIT",
  message: "Too many login attempts. Please try again later.",
  skipSuccessfulRequests: true,
});

// Refresh token protection

export const refreshRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  code: "REFRESH_RATE_LIMIT",
  message: "Too many token refresh requests. Please try again later.",
});
