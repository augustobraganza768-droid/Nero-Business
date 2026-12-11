
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { env } from "./config/env.js";
import { prisma } from "./config/database.js";

import {
  errorHandler,
} from "./middleware/error.middleware.js";

import {
  apiRateLimiter,
} from "./middleware/rate-limit.middleware.js";

import {
  sendError,
} from "./shared/http/response.js";

import {
  authRouter,
} from "./modules/auth/auth.routes.js";

import { organizationsRouter } from "./modules/organizations/organizations.routes.js";

export const app = express();

// Disable Express identification

app.disable("x-powered-by");

// Security headers

app.use(helmet());

// Trusted frontend origins

const allowedOrigins =
  env.NODE_ENV === "production"
    ? []
    : ["http://localhost:5173"];

// CORS security configuration

app.use(
  cors({
    origin: allowedOrigins,

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
      "HEAD",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Nero-CSRF",
    ],

    exposedHeaders: [
      "RateLimit",
      "RateLimit-Policy",
      "Retry-After",
    ],

    maxAge: 600,
  }),
);

// General API rate limiting

app.use("/api", apiRateLimiter);

// Request body configuration

app.use(
  express.json({
    limit: "1mb",
  }),
);

// Secure cookie parsing

app.use(cookieParser());

// Main API endpoint

app.get("/", (_req, res) => {
  res.status(200).json({
    name: env.APP_NAME,
    edition: "Enterprise Edition",
    version: "1.0.0",
    status: "operational",
    message: "Welcome to Nero Business API",
  });
});

// Application health endpoint

app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    environment: env.NODE_ENV,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// Database health endpoint

app.get("/api/v1/health/database", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
    });

  } catch {
    res.status(503).json({
      status: "error",
      database: "unavailable",
      timestamp: new Date().toISOString(),
    });
  }
});

// Authentication API routes

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/organizations", organizationsRouter);

// Not found handler

app.use((_req, res) => {
  sendError(
    res,
    404,
    "NOT_FOUND",
    "The requested resource was not found",
  );
});

// Centralized error handler

app.use(errorHandler);
