
import type { RequestHandler } from "express";

import {
  verifyAccessToken,
} from "../modules/auth/token.service.js";

import type {
  AccessTokenPayload,
} from "../modules/auth/token.service.js";

import {
  getActiveSession,
} from "../modules/auth/session.service.js";

export const authenticate: RequestHandler = async (
  req,
  res,
  next,
) => {
  const authorization = req.get("authorization");

  res.setHeader("Cache-Control", "no-store");

  // Validate the authorization header

  if (!authorization) {
    res.setHeader("WWW-Authenticate", "Bearer");

    res.status(401).json({
      error: "UNAUTHENTICATED",
      message: "Authentication is required",
    });

    return;
  }

  const match = /^Bearer ([^\s,]+)$/i.exec(
    authorization,
  );

  const token = match?.[1];

  if (!token || token.length > 4096) {
    res.setHeader("WWW-Authenticate", "Bearer");

    res.status(401).json({
      error: "UNAUTHENTICATED",
      message: "Invalid authorization header",
    });

    return;
  }

  // Verify the JWT cryptographically

  let payload: AccessTokenPayload;

  try {
    payload = await verifyAccessToken(token);
  } catch {
    res.setHeader(
      "WWW-Authenticate",
      'Bearer error="invalid_token"',
    );

    res.status(401).json({
      error: "UNAUTHENTICATED",
      message: "Invalid or expired access token",
    });

    return;
  }

  // Verify the session in PostgreSQL

  try {
    const session = await getActiveSession(
      payload.sessionId,
      payload.userId,
    );

    if (!session) {
      res.setHeader(
        "WWW-Authenticate",
        'Bearer error="invalid_token"',
      );

      res.status(401).json({
        error: "UNAUTHENTICATED",
        message: "Invalid or expired session",
      });

      return;
    }

    // Store the verified authentication context

    res.locals.userId = payload.userId;
    res.locals.sessionId = payload.sessionId;
    res.locals.tokenId = payload.tokenId;

    next();

  } catch (error) {
    next(error);
  }
};

