
import type { RequestHandler } from "express";

import { env } from "../config/env.js";

import {
  sendError,
} from "../shared/http/response.js";

// Allowed frontend origins

const TRUSTED_ORIGINS: ReadonlySet<string> =
  new Set(
    env.NODE_ENV === "production"
      ? []
      : ["http://localhost:5173"],
  );

// HTTP methods that must not modify data

const SAFE_METHODS: ReadonlySet<string> =
  new Set([
    "GET",
    "HEAD",
    "OPTIONS",
  ]);

// CSRF protection middleware

export const csrfProtection: RequestHandler = (
  req,
  res,
  next,
) => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  res.setHeader("Cache-Control", "no-store");

  // Validate the request origin

  const origin = req.get("origin");

  if (!origin || !TRUSTED_ORIGINS.has(origin)) {
    sendError(
      res,
      403,
      "CSRF_ORIGIN_REJECTED",
      "Request origin is not allowed",
    );

    return;
  }

  // Reject cross-site browser requests

  const fetchSite = req.get("sec-fetch-site");

  if (fetchSite === "cross-site") {
    sendError(
      res,
      403,
      "CSRF_CROSS_SITE_REJECTED",
      "Cross-site requests are not allowed",
    );

    return;
  }

  // Require a custom request header

  const csrfHeader = req.get("x-nero-csrf");

  if (csrfHeader !== "1") {
    sendError(
      res,
      403,
      "CSRF_HEADER_REQUIRED",
      "Required security header is missing",
    );

    return;
  }

  next();
};
