
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// Load environment variables

dotenv.config({
  path: fileURLToPath(
    new URL("../../../../.env", import.meta.url),
  ),
});

// Environment configuration schema

const envSchema = z.object({

  // Application configuration

  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  APP_NAME: z
    .string()
    .min(1)
    .default("NeroBusiness"),

  PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(3000),

  // PostgreSQL configuration

  DATABASE_URL: z.string().url().optional(),
  POSTGRES_USER: z.string().min(1).optional(),

  POSTGRES_PASSWORD: z.string().min(1).optional(),

  POSTGRES_DB: z.string().min(1).optional(),

  POSTGRES_PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(5432),

  // JWT configuration

  JWT_ACCESS_SECRET: z
    .string()
    .regex(/^[a-fA-F0-9]{128}$/),

  JWT_ACCESS_EXPIRES_IN: z
    .enum(["5m", "10m", "15m", "30m"])
    .default("15m"),

  JWT_ISSUER: z
    .string()
    .min(1)
    .default("nero-business"),

  JWT_AUDIENCE: z
    .string()
    .min(1)
    .default("nero-business-api"),

  // Session configuration

  REFRESH_TOKEN_EXPIRES_DAYS: z.coerce
    .number()
    .int()
    .min(1)
    .max(30)
    .default(7),

  // Password security

  BCRYPT_ROUNDS: z.coerce
    .number()
    .int()
    .min(12)
    .max(14)
    .default(12),

  // Google Identity configuration

  GOOGLE_CLIENT_ID: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9-]+\.apps\.googleusercontent\.com$/,
      "Invalid Google OAuth Client ID",
    ),

  // SMTP configuration

  BREVO_API_KEY: z.string().min(1).optional(),
  SMTP_HOST: z.string().min(1).default("127.0.0.1"),

  SMTP_PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535).default(1025),

  SMTP_SECURE: z
    .enum(["true", "false"]).default("false")
    .transform((value) => value === "true"),

  SMTP_USER: z.string().default(""),

  SMTP_PASSWORD: z.string().default(""),

  // Email configuration

  EMAIL_FROM_NAME: z.string().min(1),

  EMAIL_FROM_ADDRESS: z.string().email(),

  // Frontend configuration

  FRONTEND_URL: z.string().url(),

});

// Validate environment variables

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error(
    "Invalid environment configuration:",
    result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  );

  process.exit(1);
}

// Export validated environment

export const env = result.data;
if (env.NODE_ENV === "production") {
  const url = new URL(env.FRONTEND_URL);
  if (!env.DATABASE_URL || !env.BREVO_API_KEY || url.protocol !== "https:" || url.origin !== env.FRONTEND_URL) {
    throw new Error("Production requires DATABASE_URL, BREVO_API_KEY and an exact HTTPS FRONTEND_URL origin");
  }
} else if (!env.POSTGRES_USER || !env.POSTGRES_PASSWORD || !env.POSTGRES_DB) {
  throw new Error("Local PostgreSQL configuration is required");
}
export const trustedOrigins = env.NODE_ENV === "production" ? [env.FRONTEND_URL] : ["http://localhost:5173"];

