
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
  createPasswordRecoveryToken,
} from "../modules/auth/password-recovery.service.js";

const email = `recovery-api-${randomUUID()}@example.test`;

const oldPassword = "NeroBusinessOld2026!";
const newPassword = "NeroBusinessNew2026!";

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

  const user = await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "RecoveryApiTest",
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
  console.log("PASSWORD RECOVERY API TESTS\n");

  // 1. Initial authentication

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

  pass("Initial authentication successful");

  // 2. Recovery request

  const forgot = await request("/forgot-password", {
    body: { email },
  });

  assert.equal(forgot.status, 202);

  const forgotBody = await forgot.json();

  assert.equal(forgotBody.data.accepted, true);

  pass("Password recovery request accepted");

  // 3. Recovery token persisted

  const storedToken =
    await prisma.passwordResetToken.findFirstOrThrow({
      where: {
        userId: user.id,
        consumedAt: null,
      },
    });

  assert.ok(storedToken.tokenHash);

  pass("Recovery token stored in database");

  // 4. Unknown account response

  const unknown = await request("/forgot-password", {
    body: {
      email: `unknown-${randomUUID()}@example.test`,
    },
  });

  assert.equal(unknown.status, 202);

  const unknownBody = await unknown.json();

  assert.deepEqual(
    unknownBody.data,
    forgotBody.data,
  );

  assert.equal(
    unknownBody.message,
    forgotBody.message,
  );

  pass("Generic response prevents direct account disclosure");

  // 5. Invalid email

  const invalidEmail = await request("/forgot-password", {
    body: { email: "invalid-email" },
  });

  assert.equal(invalidEmail.status, 400);

  pass("Invalid email rejected");

  // 6. CSRF protection

  const missingCsrf = await request("/forgot-password", {
    body: { email },
    csrf: false,
  });

  assert.equal(missingCsrf.status, 403);

  pass("Recovery CSRF protection enforced");

  // 7. Malformed recovery token

  const malformed = await request("/reset-password", {
    body: {
      token: "invalid-token",
      password: newPassword,
    },
  });

  assert.equal(malformed.status, 400);

  pass("Malformed recovery token rejected");

  const recovery =
    await createPasswordRecoveryToken(email);

  assert.ok(recovery);

  // 8. Weak password

  const weakPassword = await request("/reset-password", {
    body: {
      token: recovery.token,
      password: "123",
    },
  });

  assert.equal(weakPassword.status, 400);

  pass("Weak password rejected");

  // 9. Reset CSRF protection

  const resetWithoutCsrf = await request("/reset-password", {
    body: {
      token: recovery.token,
      password: newPassword,
    },
    csrf: false,
  });

  assert.equal(resetWithoutCsrf.status, 403);

  pass("Password reset CSRF protection enforced");

  // 10. Successful password reset

  const reset = await request("/reset-password", {
    body: {
      token: recovery.token,
      password: newPassword,
    },
  });

  assert.equal(reset.status, 200);

  const resetBody = await reset.json();

  assert.equal(resetBody.data.passwordReset, true);

  pass("Password reset successful");

  // 11. Previous session revoked

  const oldSession = await request("/me", {
    method: "GET",
    token: accessToken,
  });

  assert.equal(oldSession.status, 401);

  pass("Previous access session revoked");

  // 12. Old password rejected

  const oldLogin = await request("/login", {
    body: {
      email,
      password: oldPassword,
    },
  });

  assert.equal(oldLogin.status, 401);

  pass("Old password rejected");

  // 13. New password accepted

  const newLogin = await request("/login", {
    body: {
      email,
      password: newPassword,
    },
  });

  assert.equal(newLogin.status, 200);

  pass("New password accepted");

  // 14. Token replay rejected

  const replay = await request("/reset-password", {
    body: {
      token: recovery.token,
      password: newPassword,
    },
  });

  assert.equal(replay.status, 400);

  pass("Recovery token replay rejected");

  // 15. Sensitive response caching disabled

  assert.equal(
    reset.headers.get("cache-control"),
    "no-store",
  );

  assert.equal(
    forgot.headers.get("cache-control"),
    "no-store",
  );

  pass("Sensitive response caching disabled");

  console.log(
    `\n${passed}/15 INTEGRATION TESTS PASSED\n`,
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
