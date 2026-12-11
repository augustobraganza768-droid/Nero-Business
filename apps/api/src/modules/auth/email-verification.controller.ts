
import type { RequestHandler } from "express";
import { z } from "zod";

import {
  sendSuccess,
} from "../../shared/http/response.js";

import {
  AppError,
} from "../../shared/http/app-error.js";

import {
  verifyEmailToken,
  EmailVerificationError,
} from "./email-verification.service.js";

import {
  sendVerificationEmail,
} from "./email-verification-delivery.service.js";

const verificationSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export const verifyEmailController: RequestHandler =
  async (req, res, next) => {

    try {
      const input =
        verificationSchema.parse(req.body);

      await verifyEmailToken(input.token);

      res.setHeader(
        "Cache-Control",
        "no-store",
      );

      sendSuccess(
        res,
        { verified: true },
        "Email verified successfully",
      );

    } catch (error: unknown) {

      if (error instanceof EmailVerificationError) {
        next(
          new AppError(
            400,
            "INVALID_VERIFICATION_TOKEN",
            "Invalid or expired verification token",
          ),
        );

        return;
      }

      next(error);
    }
  };

export const resendVerificationController: RequestHandler =
  async (_req, res, next) => {

    try {
      const userId: unknown = res.locals.userId;

      if (typeof userId !== "string") {
        throw new AppError(
          401,
          "UNAUTHENTICATED",
          "Authentication required",
        );
      }

      await sendVerificationEmail(userId);

      res.setHeader(
        "Cache-Control",
        "no-store",
      );

      sendSuccess(
        res,
        { accepted: true },
        "Verification request processed",
      );

    } catch (error: unknown) {
      next(error);
    }
  };

  