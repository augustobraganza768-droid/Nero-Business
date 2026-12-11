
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
  hashPassword,
} from "../modules/auth/password.service.js";

import {
  createSession,
  revokeSession,
} from "../modules/auth/session.service.js";

import {
  authenticate,
} from "../middleware/authentication.middleware.js";

import {
  requireRecentAuthentication,
} from "../middleware/recent-authentication.middleware.js";

import express from "express";

const email =
  `reauth-api-${randomUUID()}@example.test`;

const password = "NeroBusinessSecurity2026!";

let server: Server | undefined;
let connected = false;
let baseUrl = "";
let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/12 - ${message}`);
}

async function reauthenticate(
  token?: string,
  body: unknown = { password },
  csrf = true,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: "http://localhost:5173",
  };

  if (csrf) {
    headers["X-Nero-CSRF"] = "1";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return fetch(
    `${baseUrl}/api/v1/auth/reauthenticate`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    },
  );
}

async function sensitiveOperation(token: string) {
  return fetch(
    `${baseUrl}/test/sensitive-operation`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );
}

async function run(): Promise<void> {
  assert.equal(env.NODE_ENV, "development");

  await connectDatabase();
  connected = true;

  const user = await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "ReauthenticationApiTest",
      passwordHash: await hashPassword(password),
      emailVerifiedAt: new Date(),
      isActive: true,
    },
  });

  const session = await createSession({
    userId: user.id,
  });

  const secondSession = await createSession({
    userId: user.id,
  });

  const token = session.accessToken;

  // Temporary application for integration testing.

  const testApp = express();

  testApp.get(
    "/test/sensitive-operation",
    authenticate,
    requireRecentAuthentication,
    (_req, res) => {
      res.status(200).json({
        success: true,
      });
    },
  );

  testApp.use(app);

  server = await new Promise<Server>(
    (resolve, reject) => {
      const instance = testApp.listen(
        0,
        "127.0.0.1",
      );

      instance.once(
        "listening",
        () => resolve(instance),
      );

      instance.once("error", reject);
    },
  );

  const address = server.address();

  assert.ok(
    address && typeof address !== "string",
  );

  baseUrl =
    `http://127.0.0.1:${address.port}`;

  console.log("\nNERO BUSINESS");
  console.log(
    "REAUTHENTICATION API SECURITY TESTS\n",
  );

  // 1. Authentication required.

  const anonymous = await reauthenticate();

  assert.equal(anonymous.status, 401);

  pass("Anonymous request rejected");

  // 2. CSRF protection.

  const csrfRejected = await reauthenticate(
    token,
    { password },
    false,
  );

  assert.equal(csrfRejected.status, 403);

  pass("CSRF protection enforced");

  // 3. Verified email required.

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: null },
  });

  const unverified = await reauthenticate(token);

  assert.equal(unverified.status, 403);

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });

  pass("Unverified account rejected");

  // 4. Recent session accepted.

  const recent = await sensitiveOperation(token);

  assert.equal(recent.status, 200);

  pass("Recently authenticated session accepted");

  // 5. Expired authentication window.

  const oldDate = new Date(
    Date.now() - 6 * 60 * 1000,
  );

  await prisma.session.updateMany({
    where: {
      userId: user.id,
    },
    data: {
      createdAt: oldDate,
      reauthenticatedAt: null,
    },
  });

  const expired = await sensitiveOperation(token);

  assert.equal(expired.status, 403);

  const expiredBody = await expired.json();

  assert.equal(
    expiredBody.error.code,
    "RECENT_AUTHENTICATION_REQUIRED",
  );

  pass("Expired authentication window rejected");

  // 6. Invalid request body.

  const invalidBody = await reauthenticate(
    token,
    {},
  );

  assert.equal(invalidBody.status, 400);

  pass("Invalid request body rejected");

  // 7. Incorrect password.

  const incorrect = await reauthenticate(
    token,
    {
      password: "IncorrectPassword2026!",
    },
  );

  assert.equal(incorrect.status, 403);

  const incorrectBody = await incorrect.json();

  assert.equal(
    incorrectBody.error.code,
    "REAUTHENTICATION_FAILED",
  );

  pass("Incorrect password rejected");

  // 8. Successful reauthentication.

  const success = await reauthenticate(token);

  assert.equal(success.status, 200);

  const successBody = await success.json();

  assert.equal(
    successBody.data.reauthenticated,
    true,
  );

  assert.equal(
    new Date(
      successBody.data.validUntil,
    ).getTime() -
      new Date(
        successBody.data.reauthenticatedAt,
      ).getTime(),
    5 * 60 * 1000,
  );

  assert.equal(
    success.headers.get("cache-control"),
    "no-store",
  );

  pass("Identity successfully reverified");

  // 9. Sensitive operation authorized.

  const authorized =
    await sensitiveOperation(token);

  assert.equal(authorized.status, 200);

  pass("Sensitive operation authorized");

  // 10. Independent device protection.

  const otherDevice = await sensitiveOperation(
    secondSession.accessToken,
  );

  assert.equal(otherDevice.status, 403);

  pass("Other device remains protected");

  // 11. Account-level rate limiting.

  for (let attempt = 0; attempt < 3; attempt++) {
    const failed = await reauthenticate(
      token,
      {
        password: "IncorrectPassword2026!",
      },
    );

    assert.equal(failed.status, 403);
  }

  const limited = await reauthenticate(
    secondSession.accessToken,
  );

  assert.equal(limited.status, 429);

  const limitedBody = await limited.json();

  assert.equal(
    limitedBody.error.code,
    "REAUTHENTICATION_RATE_LIMIT",
  );

  pass("Account-level rate limiting enforced");

  // 12. Revoked session protection.

  await revokeSession(
    session.sessionId,
    user.id,
    "SECURITY_TEST",
  );

  const revoked =
    await sensitiveOperation(token);

  assert.equal(revoked.status, 401);

  const revokedReauthentication =
    await reauthenticate(token);

  assert.equal(
    revokedReauthentication.status,
    401,
  );

  pass("Revoked session rejected");

  console.log(
    `\n${passed}/12 API SECURITY TESTS PASSED\n`,
  );
}

async function cleanup(): Promise<void> {
  try {
    if (server) {
      const activeServer = server;

      await new Promise<void>(
        (resolve, reject) => {
          activeServer.close((error) => {
            if (error) reject(error);
            else resolve();
          });

          activeServer.closeIdleConnections();
        },
      );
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
    console.error(
      "API SECURITY TEST FAILED:",
      error,
    );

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
