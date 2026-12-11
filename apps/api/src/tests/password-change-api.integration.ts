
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
} from "../modules/auth/session.service.js";

import {
  clearLoginFailures,
} from "../modules/auth/login-protection.service.js";

const email = `password-change-api-${randomUUID()}@example.test`;

const oldPassword = "NeroBusinessOld2026!";
const newPassword = "NeroBusinessNew2026!";

let server: Server | undefined;
let baseUrl = "";
let connected = false;
let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/15 - ${message}`);
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string;
  cookie?: string;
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

  if (options.cookie) {
    headers.Cookie = options.cookie;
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

  const user = await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "PasswordChangeApiTest",
      passwordHash: await hashPassword(oldPassword),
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
  console.log("PASSWORD CHANGE API SECURITY TESTS\n");

  const login = await request("/login", {
    body: {
      email,
      password: oldPassword,
    },
  });

  assert.equal(login.status, 200);

  const loginBody = await login.json();
  const accessToken = loginBody.data.tokens.accessToken;

  assert.ok(accessToken);

  const refreshCookie = login.headers
    .getSetCookie()
    .find((cookie) =>
      cookie.startsWith("nero_refresh_token="),
    )
    ?.split(";")[0];

  assert.ok(refreshCookie);

  const secondSession = await createSession({
    userId: user.id,
  });

  const validBody = {
    currentPassword: oldPassword,
    newPassword,
  };

  // 1. Authentication required.

  const anonymous = await request("/change-password", {
    body: validBody,
  });

  assert.equal(anonymous.status, 401);

  pass("Anonymous password change rejected");

  // 2. CSRF protection.

  const csrfRejected = await request("/change-password", {
    token: accessToken,
    body: validBody,
    csrf: false,
  });

  assert.equal(csrfRejected.status, 403);

  pass("CSRF protection enforced");

  // 3. Unverified account.

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: null },
  });

  const unverified = await request("/change-password", {
    token: accessToken,
    body: validBody,
  });

  assert.equal(unverified.status, 403);

  pass("Unverified account rejected");

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });

  // 4. Incorrect current password.

  const incorrect = await request("/change-password", {
    token: accessToken,
    body: {
      currentPassword: "IncorrectPassword2026!",
      newPassword,
    },
  });

  assert.equal(incorrect.status, 400);

  pass("Incorrect current password rejected");

  // 5. Weak new password.

  const weak = await request("/change-password", {
    token: accessToken,
    body: {
      currentPassword: oldPassword,
      newPassword: "123",
    },
  });

  assert.equal(weak.status, 400);

  pass("Weak new password rejected");

  // 6. Password reuse.

  const reused = await request("/change-password", {
    token: accessToken,
    body: {
      currentPassword: oldPassword,
      newPassword: oldPassword,
    },
  });

  assert.equal(reused.status, 400);

  const reusedBody = await reused.json();

  assert.equal(
    reusedBody.error.code,
    "PASSWORD_REUSE_NOT_ALLOWED",
  );

  pass("Current password reuse rejected");

  // 7. Successful password change.

  const changed = await request("/change-password", {
    token: accessToken,
    cookie: refreshCookie,
    body: validBody,
  });

  assert.equal(changed.status, 200);

  const changedBody = await changed.json();

  assert.equal(
    changedBody.data.passwordChanged,
    true,
  );

  pass("Password changed successfully");

  // 8. Reauthentication required.

  assert.equal(
    changedBody.data.reauthenticationRequired,
    true,
  );

  assert.equal(
    changedBody.data.revokedSessions,
    2,
  );

  pass("All previous sessions revoked");

  // 9. Refresh cookie cleared.

  const clearedCookies = changed.headers.getSetCookie();

  assert.ok(
    clearedCookies.some((cookie) =>
      cookie.startsWith("nero_refresh_token=;"),
    ),
  );

  pass("Refresh cookie cleared");

  // 10. Previous access token rejected.

  const previousAccess = await request("/me", {
    method: "GET",
    token: accessToken,
  });

  assert.equal(previousAccess.status, 401);

  pass("Previous access token rejected");

  // 11. Other device session rejected.

  const otherDevice = await request("/me", {
    method: "GET",
    token: secondSession.accessToken,
  });

  assert.equal(otherDevice.status, 401);

  pass("Other device session rejected");

  // 12. Previous refresh token rejected.

  const previousRefresh = await request("/refresh", {
    cookie: refreshCookie,
  });

  assert.equal(previousRefresh.status, 401);

  pass("Previous refresh token rejected");

  // 13. Previous password rejected.

  const oldLogin = await request("/login", {
    body: {
      email,
      password: oldPassword,
    },
  });

  assert.equal(oldLogin.status, 401);

  pass("Previous password rejected");

  // 14. New password accepted.

  const newLogin = await request("/login", {
    body: {
      email,
      password: newPassword,
    },
  });

  assert.equal(newLogin.status, 200);

  const newLoginBody = await newLogin.json();

  const newAccessToken =
    newLoginBody.data.tokens.accessToken;

  assert.ok(newAccessToken);

  pass("New password accepted");

  // 15. Account-level rate limiting.

  const fifthAttempt = await request("/change-password", {
    token: newAccessToken,
    body: {
      currentPassword: "IncorrectPassword2026!",
      newPassword: "NeroAlternativePassword2026!",
    },
  });

  assert.equal(fifthAttempt.status, 400);

  const rateLimited = await request("/change-password", {
    token: newAccessToken,
    body: {
      currentPassword: newPassword,
      newPassword: "NeroAlternativePassword2026!",
    },
  });

  assert.equal(rateLimited.status, 429);

  const rateLimitedBody = await rateLimited.json();

  assert.equal(
    rateLimitedBody.error.code,
    "PASSWORD_CHANGE_RATE_LIMIT",
  );

  assert.equal(
    changed.headers.get("cache-control"),
    "no-store",
  );

  pass("Account rate limiting and cache protection enforced");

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
