
import type {
  Request,
  Response,
  CookieOptions,
} from "express";

import { env } from "../../config/env.js";

const IS_PRODUCTION =
  env.NODE_ENV === "production";

const COOKIE_NAME = IS_PRODUCTION
  ? "__Secure-nero_google_binding"
  : "nero_google_binding";

const BINDING_PATTERN = /^[a-f0-9]{64}$/;

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: "strict",
  path: "/api/v1/auth/google",
};

export function setGoogleBindingCookie(
  res: Response,
  binding: string,
  expiresAt: Date,
): void {
  if (!BINDING_PATTERN.test(binding)) {
    throw new Error("Invalid Google binding");
  }

  res.cookie(COOKIE_NAME, binding, {
    ...cookieOptions,
    expires: expiresAt,
  });

  res.setHeader("Cache-Control", "no-store");
}

export function getGoogleBindingCookie(
  req: Request,
): string | null {
  const binding: unknown =
    req.cookies?.[COOKIE_NAME];

  if (
    typeof binding !== "string" ||
    !BINDING_PATTERN.test(binding)
  ) {
    return null;
  }

  return binding;
}

export function clearGoogleBindingCookie(
  res: Response,
): void {
  res.clearCookie(COOKIE_NAME, cookieOptions);
  res.setHeader("Cache-Control", "no-store");
}
