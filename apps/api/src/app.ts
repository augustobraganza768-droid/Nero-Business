
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { fileURLToPath } from "node:url";
import { env, trustedOrigins } from "./config/env.js";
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

if (env.NODE_ENV === "production") app.set("trust proxy", 1);
app.use(helmet(env.NODE_ENV === "production" ? {
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  contentSecurityPolicy: { directives: {
    scriptSrc: ["'self'", "https://accounts.google.com/gsi/client"],
    styleSrc: ["'self'", "'unsafe-inline'", "https://accounts.google.com/gsi/style"],
    frameSrc: ["https://accounts.google.com"],
    connectSrc: ["'self'", "https://accounts.google.com/gsi/"],
    imgSrc: ["'self'", "data:", "https://*.googleusercontent.com"],
  } },
} : {}));

// Trusted frontend origins

const allowedOrigins = trustedOrigins;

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

app.get(env.NODE_ENV === "production" ? "/api" : "/", (_req, res) => {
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

// Serve the frontend from the same HTTPS origin as the API.
if (env.NODE_ENV === "production") {
  const webDist = fileURLToPath(new URL("../../web/dist/", import.meta.url));
  app.use(express.static(webDist, { index: false }));
  app.get(/^(?!\/api(?:\/|$)).*$/, (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile("index.html", { root: webDist });
  });
}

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
