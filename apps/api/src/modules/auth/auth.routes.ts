
import { Router } from "express";

import {
  authenticate,
} from "../../middleware/authentication.middleware.js";

import {
  csrfProtection,
} from "../../middleware/csrf.middleware.js";

import {
  registerRateLimiter,
  loginRateLimiter,
  refreshRateLimiter,
} from "../../middleware/rate-limit.middleware.js";

import {
  loginController,
  refreshController,
  logoutController,
  logoutAllController,
  meController,
  sessionsController,
  revokeSessionController,
} from "./auth.controller.js";

import {
  googleRouter,
} from "./google.routes.js";

import {
  emailVerificationRouter,
} from "./email-verification.routes.js";

import {
  registerWithVerificationController,
} from "./registration-verification.controller.js";

import {
  passwordRecoveryRouter,
} from "./password-recovery.routes.js";

import {
  passwordChangeRouter,
} from "./password-change.routes.js";

import {
  reauthenticationRouter,
} from "./reauthentication.routes.js";

import {
  googleProtectedRouter,
} from "./google-protected.routes.js";

export const authRouter = Router();

authRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

authRouter.use(csrfProtection);

// Public authentication routes.

authRouter.post(
  "/register",
  registerRateLimiter,
  registerWithVerificationController,
);

authRouter.post(
  "/login",
  loginRateLimiter,
  loginController,
);

authRouter.post(
  "/refresh",
  refreshRateLimiter,
  refreshController,
);

authRouter.use("/google", googleRouter);

authRouter.use(emailVerificationRouter);

authRouter.use(passwordRecoveryRouter);

// Protected authentication routes.

authRouter.use(authenticate);

authRouter.use(passwordChangeRouter);

authRouter.use(reauthenticationRouter);

authRouter.use(googleProtectedRouter);

authRouter.post("/logout", logoutController);

authRouter.post("/logout-all", logoutAllController);

authRouter.get("/me", meController);

authRouter.get("/sessions", sessionsController);

authRouter.delete(
  "/sessions/:id",
  revokeSessionController,
);
