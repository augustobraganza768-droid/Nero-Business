
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import express from "express";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  requireVerifiedEmail,
} from "../middleware/email-verification.middleware.js";

import {
  authenticate,
} from "../middleware/authentication.middleware.js";

import {
  createSession,
} from "../modules/auth/session.service.js";

const email = `guard-${randomUUID()}@example.test`;

let server: Server | undefined;
let baseUrl = "";
let connected = false;
let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/10 - ${message}`);
}

async function request(token?: string) {
  const headers: Record<string, string> = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return fetch(`${baseUrl}/protected`, {
    headers,
  });
}

async function run(): Promise<void> {
  await connectDatabase();
  connected = true;

  const user = await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "GuardTest",
      isActive: true,
    },
  });

  const session = await createSession({
    userId: user.id,
  });

  const testApp = express();

  testApp.get(
    "/protected",
    authenticate,
    requireVerifiedEmail,
    (_req, res) => {
      res.status(200).json({
        success: true,
        accessGranted: true,
      });
    },
  );

  server = await new Promise<Server>((resolve, reject) => {
    const instance = testApp.listen(0, "127.0.0.1");

    instance.once("listening", () => resolve(instance));
    instance.once("error", reject);
  });

  const address = server.address();

  assert.ok(address && typeof address !== "string");

  baseUrl = `http://127.0.0.1:${address.port}`;

  console.log("\nNERO BUSINESS");
  console.log("EMAIL VERIFICATION GUARD TESTS\n");

  // 1. Missing authentication

  const anonymous = await request();

  assert.equal(anonymous.status, 401);

  pass("Anonymous access rejected");

  // 2. Invalid access token

  const invalid = await request("invalid-token");

  assert.equal(invalid.status, 401);

  pass("Invalid access token rejected");

  // 3. Unverified account

  const unverified = await request(session.accessToken);

  assert.equal(unverified.status, 403);

  pass("Unverified account blocked");

  // 4. Correct security error

  const unverifiedBody = await unverified.json();

  assert.equal(
    unverifiedBody.error.code,
    "EMAIL_VERIFICATION_REQUIRED",
  );

  pass("Verification error code returned");

  // 5. Sensitive response caching

  assert.equal(
    unverified.headers.get("cache-control"),
    "no-store",
  );

  pass("Sensitive response caching disabled");

  // Verify the test account

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifiedAt: new Date(),
    },
  });

  // 6. Verified account

  const verified = await request(session.accessToken);

  assert.equal(verified.status, 200);

  pass("Verified account granted access");

  // 7. Protected handler execution

  const verifiedBody = await verified.json();

  assert.equal(verifiedBody.accessGranted, true);

  pass("Protected handler executed successfully");

  // 8. Inactive account

  await prisma.user.update({
    where: { id: user.id },
    data: { isActive: false },
  });

  const inactive = await request(session.accessToken);

  assert.equal(inactive.status, 401);

  pass("Inactive account rejected");

  await prisma.user.update({
    where: { id: user.id },
    data: { isActive: true },
  });

  // 9. Verification status removed

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: null },
  });

  const verificationRemoved =
    await request(session.accessToken);

  assert.equal(verificationRemoved.status, 403);

  pass("Removed verification immediately enforced");

  // 10. Revoked session

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });

  await prisma.session.update({
    where: { id: session.sessionId },
    data: {
      revokedAt: new Date(),
      revocationReason: "SECURITY_TEST",
    },
  });

  const revoked = await request(session.accessToken);

  assert.equal(revoked.status, 401);

  pass("Revoked session rejected");

  console.log(
    `\n${passed}/10 SECURITY TESTS PASSED\n`,
  );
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
    console.error("SECURITY TEST FAILED:", error);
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
