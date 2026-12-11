
import type {
  Request,
  Response,
  CookieOptions,
} from "express";

import { env } from "../../config/env.js";

const IS_PRODUCTION =
  env.NODE_ENV === "production";

export const REFRESH_COOKIE_NAME =
  IS_PRODUCTION
    ? "__Secure-nero_refresh_token"
    : "nero_refresh_token";

const REFRESH_TOKEN_PATTERN =
  /^[a-f0-9]{128}$/;

// Base security configuration

function getCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: "strict",
    path: "/api/v1/auth",
  };
}

// Store the refresh token securely

export function setRefreshTokenCookie(
  res: Response,
  refreshToken: string,
  expiresAt: Date,
): void {
  if (!REFRESH_TOKEN_PATTERN.test(refreshToken)) {
    throw new Error("Invalid refresh token format");
  }

  if (
    !Number.isFinite(expiresAt.getTime()) ||
    expiresAt.getTime() <= Date.now()
  ) {
    throw new Error("Invalid cookie expiration");
  }

  res.cookie(
    REFRESH_COOKIE_NAME,
    refreshToken,
    {
      ...getCookieOptions(),
      expires: expiresAt,
    },
  );

  res.setHeader("Cache-Control", "no-store");
}

// Retrieve the refresh token

export function getRefreshTokenCookie(
  req: Request,
): string | null {
  const token: unknown =
    req.cookies?.[REFRESH_COOKIE_NAME];

  if (
    typeof token !== "string" ||
    !REFRESH_TOKEN_PATTERN.test(token)
  ) {
    return null;
  }

  return token;
}

// Remove the refresh token cookie

export function clearRefreshTokenCookie(
  res: Response,
): void {
  res.clearCookie(
    REFRESH_COOKIE_NAME,
    getCookieOptions(),
  );

  res.setHeader("Cache-Control", "no-store");
}
