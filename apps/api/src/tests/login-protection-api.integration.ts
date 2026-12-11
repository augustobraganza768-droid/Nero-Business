
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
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
  clearLoginFailures,
  getLoginProtectionStatus,
} from "../modules/auth/login-protection.service.js";

const email = `brute-force-${randomUUID()}@example.test`;

const unknownEmail =
  `unknown-${randomUUID()}@example.test`;

const password = "NeroBusinessSecurity2026!";
const wrongPassword = "IncorrectPassword2026!";

const identifierHash = createHmac(
  "sha256",
  env.JWT_ACCESS_SECRET,
)
  .update("nero-login-protection:")
  .update(email)
  .digest("hex");

let server: Server | undefined;
let baseUrl = "";
let connected = false;
let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/15 - ${message}`);
}

async function login(
  accountEmail: string,
  accountPassword: string,
  csrf = true,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: "http://localhost:5173",
  };

  if (csrf) {
    headers["X-Nero-CSRF"] = "1";
  }

  return fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      email: accountEmail,
      password: accountPassword,
    }),
  });
}

async function run(): Promise<void> {
  assert.equal(env.NODE_ENV, "development");

  await connectDatabase();
  connected = true;

  await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "BruteForceTest",
      passwordHash: await hashPassword(password),
      emailVerifiedAt: new Date(),
      isActive: true,
    },
  });

  server = await new Promise<Server>((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1");

    instance.once("listening", () => resolve(instance));
    instance.once("error", reject);
  });

  const address = server.address();

  assert.ok(address && typeof address !== "string");

  baseUrl = `http://127.0.0.1:${address.port}`;

  console.log("\nNERO BUSINESS");
  console.log("BRUTE FORCE API SECURITY TESTS\n");

  // 1. Initial authentication

  const initial = await login(email, password);

  assert.equal(initial.status, 200);

  pass("Initial authentication successful");

  // 2. CSRF protection

  const csrfRejected = await login(
    email,
    wrongPassword,
    false,
  );

  assert.equal(csrfRejected.status, 403);

  pass("CSRF protection enforced");

  // 3. Invalid password

  const invalid = await login(email, wrongPassword);

  assert.equal(invalid.status, 401);

  const invalidBody = await invalid.json();

  pass("Invalid password rejected");

  // 4. Failed attempt persisted

  const first = await getLoginProtectionStatus(email);

  assert.equal(first.failedAttempts, 1);
  assert.equal(first.isLocked, false);

  pass("Failed authentication recorded");

  // 5. Unknown account

  const unknown = await login(
    unknownEmail,
    wrongPassword,
  );

  assert.equal(unknown.status, 401);

  const unknownBody = await unknown.json();

  assert.deepEqual(
    unknownBody.error,
    invalidBody.error,
  );

  pass("Unknown account returns generic error");

  // 6. Independent protection counters

  const unknownStatus =
    await getLoginProtectionStatus(unknownEmail);

  assert.equal(unknownStatus.failedAttempts, 1);

  const existingStatus =
    await getLoginProtectionStatus(email);

  assert.equal(existingStatus.failedAttempts, 1);

  pass("Account protection counters isolated");

  // 7. Four failed attempts

  for (let i = 0; i < 3; i++) {
    const response = await login(
      email,
      wrongPassword,
    );

    assert.equal(response.status, 401);
  }

  const fourth = await getLoginProtectionStatus(email);

  assert.equal(fourth.failedAttempts, 4);
  assert.equal(fourth.isLocked, false);

  pass("Four failed attempts remain unlocked");

  // 8. Fifth failed attempt

  const fifthResponse = await login(
    email,
    wrongPassword,
  );

  assert.equal(fifthResponse.status, 401);

  const locked = await getLoginProtectionStatus(email);

  assert.equal(locked.failedAttempts, 5);
  assert.equal(locked.isLocked, true);
  assert.ok(locked.lockedUntil);

  pass("Fifth failure activates account lock");

  // 9. Correct password during lock

  const blocked = await login(email, password);

  assert.equal(blocked.status, 401);

  const blockedBody = await blocked.json();

  assert.deepEqual(
    blockedBody.error,
    invalidBody.error,
  );

  pass("Locked account rejects valid credentials");

  // 10. Lock duration preserved

  const unchanged =
    await getLoginProtectionStatus(email);

  assert.equal(
    unchanged.lockedUntil?.getTime(),
    locked.lockedUntil.getTime(),
  );

  assert.equal(unchanged.failedAttempts, 5);

  pass("Blocked requests do not extend lock");

  // 11. Sensitive response caching

  assert.equal(
    blocked.headers.get("cache-control"),
    "no-store",
  );

  pass("Sensitive response caching disabled");

  // Simulate lock expiration.

  await prisma.loginProtection.update({
    where: { identifierHash },
    data: {
      lockedUntil: new Date(Date.now() - 1000),
    },
  });

  // 12. Authentication after expiration

  const recovered = await login(email, password);

  assert.equal(recovered.status, 200);

  const recoveredBody = await recovered.json();

  assert.ok(recoveredBody.data.tokens.accessToken);

  pass("Authentication restored after lock expiration");

  // 13. Successful authentication clears failures

  const cleared = await getLoginProtectionStatus(email);

  assert.equal(cleared.failedAttempts, 0);
  assert.equal(cleared.isLocked, false);

  pass("Successful authentication clears failures");

  // 14. Refresh cookie issued

  const cookies = recovered.headers.getSetCookie();

  assert.ok(
    cookies.some((cookie) =>
      cookie.includes("nero_refresh_token="),
    ),
  );

  pass("Authenticated session refresh cookie issued");

  // 15. Protected endpoint accessible

  const protectedResponse = await fetch(
    `${baseUrl}/api/v1/auth/me`,
    {
      headers: {
        Authorization:
          `Bearer ${recoveredBody.data.tokens.accessToken}`,
        Origin: "http://localhost:5173",
      },
    },
  );

  assert.equal(protectedResponse.status, 200);

  pass("Recovered account can access authenticated API");

  console.log(
    `\n${passed}/15 API SECURITY TESTS PASSED\n`,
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
        await clearLoginFailures(email);
        await clearLoginFailures(unknownEmail);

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
    console.error("API SECURITY TEST FAILED:", error);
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

  