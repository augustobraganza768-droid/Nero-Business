
import type { RequestHandler } from "express";
import { z } from "zod";

import {
  createGoogleChallenge,
} from "./google-challenge.service.js";

import {
  verifyGoogleCredential,
  InvalidGoogleCredentialError,
} from "./google-token.service.js";

import {
  loginWithGoogleIdentity,
  GoogleAccountConflictError,
  GoogleAccountUnavailableError,
} from "./google-account.service.js";

import {
  setGoogleBindingCookie,
  getGoogleBindingCookie,
  clearGoogleBindingCookie,
} from "./google-cookie.service.js";

import {
  setRefreshTokenCookie,
} from "./cookie.service.js";

import {
  sendSuccess,
} from "../../shared/http/response.js";

import {
  AppError,
} from "../../shared/http/app-error.js";

const credentialSchema = z.object({
  credential: z.string().min(1).max(16384),
}).strict();

export const googleChallengeController:
  RequestHandler = async (_req, res, next) => {
    try {
      const challenge =
        await createGoogleChallenge();

      setGoogleBindingCookie(
        res,
        challenge.binding,
        challenge.expiresAt,
      );

      sendSuccess(
        res,
        {
          nonce: challenge.nonce,
          expiresAt: challenge.expiresAt,
        },
        "Google challenge created",
        201,
      );
    } catch (error: unknown) {
      next(error);
    }
  };

export const googleLoginController:
  RequestHandler = async (req, res, next) => {
    try {
      const { credential } =
        credentialSchema.parse(req.body);

      const binding =
        getGoogleBindingCookie(req);

      if (!binding) {
        throw new InvalidGoogleCredentialError();
      }

      const identity =
        await verifyGoogleCredential(
          credential,
          binding,
        );

      clearGoogleBindingCookie(res);

      const result =
        await loginWithGoogleIdentity(
          identity,
          {
            ipAddress: req.ip,
            userAgent: req
              .get("user-agent")
              ?.slice(0, 512),
          },
        );

      setRefreshTokenCookie(
        res,
        result.tokens.refreshToken,
        result.tokens.expiresAt,
      );

      sendSuccess(
        res,
        {
          user: result.user,
          tokens: {
            sessionId: result.tokens.sessionId,
            accessToken: result.tokens.accessToken,
            expiresAt: result.tokens.expiresAt,
          },
        },
        "Google authentication successful",
      );
    } catch (error: unknown) {
      clearGoogleBindingCookie(res);

      if (
        error instanceof
        InvalidGoogleCredentialError
      ) {
        next(
          new AppError(
            401,
            "INVALID_GOOGLE_CREDENTIAL",
            "Google authentication failed",
          ),
        );
        return;
      }

      if (
        error instanceof
        GoogleAccountConflictError
      ) {
        next(
          new AppError(
            409,
            "GOOGLE_ACCOUNT_CONFLICT",
            "Unable to connect Google account",
          ),
        );
        return;
      }

      if (
        error instanceof
        GoogleAccountUnavailableError
      ) {
        next(
          new AppError(
            401,
            "GOOGLE_ACCOUNT_UNAVAILABLE",
            "Google authentication failed",
          ),
        );
        return;
      }

      next(error);
    }
  };
