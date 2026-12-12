
import type { ErrorRequestHandler } from "express";

import { ZodError } from "zod";

import { Prisma } from "../generated/prisma/client.js";

import { AppError } from "../shared/http/app-error.js";
import { sendError } from "../shared/http/response.js";

import {
  RegistrationConflictError,
} from "../modules/auth/registration.service.js";

import {
  InvalidCredentialsError,
} from "../modules/auth/login.service.js";

import {
  SessionNotFoundError,
} from "../modules/auth/logout.service.js";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  res.setHeader("Cache-Control", "no-store");

  // Custom application errors

  if (error instanceof AppError) {
    sendError(
      res,
      error.statusCode,
      error.code,
      error.message,
      error.details,
    );

    return;
  }

  // Input validation errors

  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: "Invalid field value",
    }));

    sendError(
      res,
      400,
      "VALIDATION_ERROR",
      "The submitted data is invalid",
      details,
    );

    return;
  }

  // Invalid login credentials

  if (error instanceof InvalidCredentialsError) {
    sendError(
      res,
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or password",
    );

    return;
  }

  // Registration conflicts

  if (error instanceof RegistrationConflictError) {
    sendError(
      res,
      409,
      "REGISTRATION_CONFLICT",
      "Unable to register user",
    );

    return;
  }

  // Session not found

  if (error instanceof SessionNotFoundError) {
    sendError(
      res,
      404,
      "SESSION_NOT_FOUND",
      "Session not found",
    );

    return;
  }

  // Database errors

  if (
    error instanceof Prisma.PrismaClientKnownRequestError
  ) {
    switch (error.code) {
      case "P2002":
        sendError(
          res,
          409,
          "RESOURCE_CONFLICT",
          "The resource conflicts with existing data",
        );
        return;

      case "P2003":
        sendError(
          res,
          409,
          "RELATION_CONFLICT",
          "The operation conflicts with related data",
        );
        return;

      case "P2025":
        sendError(
          res,
          404,
          "RESOURCE_NOT_FOUND",
          "The requested resource was not found",
        );
        return;
    }
  }

  // Invalid JSON and oversized requests

  if (typeof error === "object" && error !== null) {
    const httpError = error as {
      type?: string;
      status?: number;
    };

    if (
      httpError.type === "entity.parse.failed" &&
      httpError.status === 400
    ) {
      sendError(
        res,
        400,
        "INVALID_JSON",
        "The request contains invalid JSON",
      );

      return;
    }

    if (
      httpError.type === "entity.too.large" &&
      httpError.status === 413
    ) {
      sendError(
        res,
        413,
        "PAYLOAD_TOO_LARGE",
        "The request exceeds the allowed size",
      );

      return;
    }
  }

  // Unexpected internal errors

console.error("[NERO BUSINESS] Unhandled error", {
  name:
    error instanceof Error
      ? error.name
      : "UnknownError",

  method: _req.method,

  code:
    error instanceof Prisma.PrismaClientKnownRequestError
      ? error.code
      : undefined,

  stackFrames:
    error instanceof Error
      ? error.stack
          ?.split("\n")
          .filter((line) => /^\s+at\s/.test(line))
          .slice(0, 8)
      : undefined,
});

  sendError(
    res,
    500,
    "INTERNAL_SERVER_ERROR",
    "An unexpected error occurred",
  );
};
