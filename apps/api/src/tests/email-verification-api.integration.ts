
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";

import { app } from "../app.js";
import { env } from "../config/env.js";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  createEmailVerificationToken,
} from "../modules/auth/email-verification.service.js";

const email = `verification-${randomUUID()}@example.test`;
const password = "NeroBusinessTest2026!";

let server: Server | undefined;
let baseUrl = "";
let passed = 0;
let connected = false;

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/15 - ${message}`);
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string;
  csrf?: boolean;
}

async function request(
  path: string,
  options: RequestOptions = {},
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: "http://localhost:5173",
  };

  if (options.csrf !== false) {
    headers["X-Nero-CSRF"] = "1";
  }

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  return fetch(`${baseUrl}/api/v1/auth${path}`, {
    method: options.method ?? "POST",
    headers,
    body: options.body === undefined
      ? undefined
      : JSON.stringify(options.body),
  });
}

async function run(): Promise<void> {
  assert.equal(env.NODE_ENV, "development");
  assert.equal(env.SMTP_HOST, "127.0.0.1");
  assert.equal(env.SMTP_PORT, 1025);

  await connectDatabase();
  connected = true;

  server = await new Promise<Server>((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1");

    instance.once("listening", () => resolve(instance));
    instance.once("error", reject);
  });

  const address = server.address();

  assert.ok(address && typeof address !== "string");

  baseUrl = `http://127.0.0.1:${address.port}`;

  console.log("\nNERO BUSINESS");
  console.log("EMAIL VERIFICATION API TESTS\n");

  const registration = await request("/register", {
    body: {
      email,
      password,
      firstName: "Nero",
      lastName: "Test",
    },
  });

  assert.equal(registration.status, 201);
  pass("User registration");

  const registrationBody = await registration.json();

  assert.equal(
    registrationBody.data.emailVerificationRequired,
    true,
  );
  pass("Email verification required");

  assert.equal(
    registrationBody.data.verificationEmailSent,
    true,
  );
  pass("Verification email sent");

  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
  });

  assert.equal(user.emailVerifiedAt, null);
  pass("New user remains unverified");

  const originalToken =
    await prisma.emailVerificationToken.findFirstOrThrow({
      where: {
        userId: user.id,
        consumedAt: null,
      },
    });

  assert.ok(originalToken.id);
  pass("Verification token stored");

  const unauthorizedResend = await request(
    "/resend-verification",
  );

  assert.equal(unauthorizedResend.status, 401);
  pass("Unauthorized resend rejected");

  const login = await request("/login", {
    body: { email, password },
  });

  assert.equal(login.status, 200);

  const loginBody = await login.json();
  const accessToken = loginBody.data.tokens.accessToken;

  assert.ok(accessToken);
  pass("Authentication successful");

  const resend = await request("/resend-verification", {
    token: accessToken,
  });

  assert.equal(resend.status, 200);
  pass("Authenticated resend successful");

  const previousToken =
    await prisma.emailVerificationToken.findUniqueOrThrow({
      where: { id: originalToken.id },
    });

  assert.ok(previousToken.consumedAt);
  pass("Previous token invalidated");

  const malformed = await request("/verify-email", {
    body: { token: "invalid-token" },
  });

  assert.equal(malformed.status, 400);
  pass("Malformed token rejected");

  const verification =
    await createEmailVerificationToken(user.id);

  const missingCsrf = await request("/verify-email", {
    body: { token: verification.token },
    csrf: false,
  });

  assert.equal(missingCsrf.status, 403);
  pass("CSRF protection enforced");

  const verify = await request("/verify-email", {
    body: { token: verification.token },
  });

  assert.equal(verify.status, 200);

  const verifyBody = await verify.json();

  assert.equal(verifyBody.data.verified, true);
  pass("Email verification successful");

  const verifiedUser = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
  });

  assert.ok(verifiedUser.emailVerifiedAt);
  pass("Verified status persisted");

  const replay = await request("/verify-email", {
    body: { token: verification.token },
  });

  assert.equal(replay.status, 400);
  pass("Token replay rejected");

  assert.equal(
    verify.headers.get("cache-control"),
    "no-store",
  );
  pass("Sensitive response caching disabled");

  console.log(`\n${passed}/15 INTEGRATION TESTS PASSED\n`);
}

async function cleanup(): Promise<void> {
  try {
    if (server) {
      const activeServer = server;

      await new Promise<void>((resolve, reject) => {
        activeServer.close((error) => {
          if (error) reject(error);
          else resolve();
        });

        activeServer.closeIdleConnections();
      });
    }
  } finally {
    if (connected) {
      try {
        await prisma.user.deleteMany({
          where: { email },
        });
      } finally {
        await disconnectDatabase();
      }
    }
  }
}

run()
  .catch((error: unknown) => {
    console.error("INTEGRATION TEST FAILED:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await cleanup();
    } catch (error: unknown) {
      console.error("Cleanup failed:", error);
      process.exitCode = 1;
    }
  });
