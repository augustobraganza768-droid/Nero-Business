
import type { RequestHandler } from "express";

import {
  registerUser,
} from "./registration.service.js";

import {
  sendVerificationEmail,
} from "./email-verification-delivery.service.js";

import {
  sendSuccess,
} from "../../shared/http/response.js";

export const registerWithVerificationController:
  RequestHandler = async (req, res, next) => {

    try {
      const user = await registerUser(req.body);

      let verificationEmailSent = false;

      try {
        await sendVerificationEmail(user.id);

        verificationEmailSent = true;

      } catch {
        console.error(
          "Registration verification email delivery failed",
        );
      }

      res.setHeader(
        "Cache-Control",
        "no-store",
      );

      sendSuccess(
        res,
        {
          user,
          emailVerificationRequired: true,
          verificationEmailSent,
        },
        "User registered successfully",
        201,
      );

    } catch (error: unknown) {
      next(error);
    }
  };
