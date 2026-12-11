
import type { RequestHandler } from "express";
import { z } from "zod";

import {
  createProtectedGoogleChallenge,
  GoogleProtectedChallengeError,
} from "./google-protected-challenge.service.js";

import {
  securelyLinkGoogleAccount,
  SecureGoogleLinkError,
} from "./secure-google-link.service.js";

import {
  InvalidGoogleCredentialError,
} from "./google-token.service.js";

import {
  GoogleChallengeError,
} from "./google-challenge.service.js";

import {
  RecentAuthenticationRequiredError,
} from "./recent-authentication.service.js";

import {
  sendSuccess,
} from "../../shared/http/response.js";

import {
  AppError,
} from "../../shared/http/app-error.js";

const linkSchema = z.object({
  password: z.string()
    .min(1)
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password exceeds maximum allowed size",
    ),

  credential: z.string().min(1).max(16384),

  binding: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

function getContext(
  userId: unknown,
  sessionId: unknown,
): {
  userId: string;
  sessionId: string;
} {
  if (
    typeof userId !== "string" ||
    typeof sessionId !== "string"
  ) {
    throw new AppError(
      401,
      "AUTHENTICATION_REQUIRED",
      "Authentication required",
    );
  }

  return { userId, sessionId };
}

export const googleLinkChallengeController: RequestHandler =
  async (_req, res, next) => {
    try {
      const context = getContext(
        res.locals.userId,
        res.locals.sessionId,
      );

      const challenge =
        await createProtectedGoogleChallenge({
          ...context,
          purpose: "LINK_ACCOUNT",
        });

      res.setHeader("Cache-Control", "no-store");

      sendSuccess(
        res,
        {
          nonce: challenge.nonce,
          binding: challenge.binding,
          expiresAt: challenge.expiresAt,
        },
        "Google linking challenge created",
        201,
      );
    } catch (error: unknown) {
      if (
        error instanceof
        RecentAuthenticationRequiredError
      ) {
        next(
          new AppError(
            403,
            "RECENT_AUTHENTICATION_REQUIRED",
            "Please authenticate again to continue",
          ),
        );

        return;
      }

      if (
        error instanceof GoogleProtectedChallengeError ||
        error instanceof GoogleChallengeError
      ) {
        next(
          new AppError(
            403,
            "GOOGLE_CHALLENGE_FAILED",
            "Unable to create Google challenge",
          ),
        );

        return;
      }

      next(error);
    }
  };

export const googleLinkController: RequestHandler =
  async (req, res, next) => {
    try {
      const context = getContext(
        res.locals.userId,
        res.locals.sessionId,
      );

      const input = linkSchema.parse(req.body);

      const result =
        await securelyLinkGoogleAccount({
          ...context,
          ...input,
        });

      res.setHeader("Cache-Control", "no-store");

      sendSuccess(
        res,
        result,
        "Google account linked successfully",
      );
    } catch (error: unknown) {
      if (
        error instanceof SecureGoogleLinkError ||
        error instanceof InvalidGoogleCredentialError
      ) {
        next(
          new AppError(
            403,
            "GOOGLE_LINK_FAILED",
            "Unable to link Google account",
          ),
        );

        return;
      }

      next(error);
    }
  };
