
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import { env } from "../config/env.js";

import {
  hashPassword,
} from "../modules/auth/password.service.js";

import {
  createSession,
  getActiveSession,
  revokeAllSessions,
  SessionCredentialsChangedError,
} from "../modules/auth/session.service.js";

import {
  loginUser,
  InvalidCredentialsError,
} from "../modules/auth/login.service.js";

import {
  changePassword,
} from "../modules/auth/password-change.service.js";

import {
  rotateRefreshToken,
} from "../modules/auth/refresh.service.js";

const email =
  `concurrency-${randomUUID()}@example.test`;

const oldPassword =
  "NeroBusinessOriginal2026!";

const newPassword =
  "NeroBusinessUpdated2026!";

let connected = false;
let passed = 0;

function pass(message: string): void {
  passed++;

  console.log(
    `PASS ${passed}/12 - ${message}`,
  );
}

async function run(): Promise<void> {
  assert.equal(env.NODE_ENV, "development");

  await connectDatabase();

  connected = true;

  const originalHash =
    await hashPassword(oldPassword);

  const user = await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "ConcurrencyTest",
      passwordHash: originalHash,
      emailVerifiedAt: new Date(),
      isActive: true,
    },
  });

  console.log("\nNERO BUSINESS");
  console.log("SESSION CONCURRENCY TESTS\n");

  // 1. Valid password hash permits session creation.

  const initialSession = await createSession({
    userId: user.id,
    expectedPasswordHash: originalHash,
  });

  assert.ok(initialSession.sessionId);

  pass("Valid credentials permit session creation");

  // 2. Invalid password hash rejected.

  await assert.rejects(
    () =>
      createSession({
        userId: user.id,
        expectedPasswordHash: "invalid-hash",
      }),
    SessionCredentialsChangedError,
  );

  pass("Invalid password hash rejected");

  // 3. Concurrent session creation.

  const concurrentSessions = await Promise.all(
    Array.from(
      { length: 5 },
      () =>
        createSession({
          userId: user.id,
          expectedPasswordHash: originalHash,
        }),
    ),
  );

  assert.equal(
    new Set(
      concurrentSessions.map(
        (session) => session.sessionId,
      ),
    ).size,
    5,
  );

  pass("Concurrent sessions have unique identifiers");

  // 4. All sessions are active.

  const activeBeforeChange =
    await prisma.session.count({
      where: {
        userId: user.id,
        revokedAt: null,
      },
    });

  assert.equal(activeBeforeChange, 6);

  pass("Concurrent session creation remains consistent");

  // 5. Concurrent password change and session creation.

  const results = await Promise.allSettled([
    changePassword(
      user.id,
      initialSession.sessionId,
      {
        currentPassword: oldPassword,
        newPassword,
      },
    ),

    createSession({
      userId: user.id,
      expectedPasswordHash: originalHash,
    }),
  ]);

  const passwordChangeResult = results[0];

  assert.ok(
    passwordChangeResult?.status === "fulfilled",
  );

  const creationResult = results[1];

  assert.ok(creationResult);

  if (creationResult.status === "rejected") {
    assert.ok(
      creationResult.reason instanceof
        SessionCredentialsChangedError,
    );
  }

  const activeAfterChange =
    await prisma.session.count({
      where: {
        userId: user.id,
        revokedAt: null,
      },
    });

  assert.equal(activeAfterChange, 0);

  pass("Concurrent password change leaves no old sessions");

  // 6. Old hash cannot create a session.

  await assert.rejects(
    () =>
      createSession({
        userId: user.id,
        expectedPasswordHash: originalHash,
      }),
    SessionCredentialsChangedError,
  );

  pass("Old password hash permanently rejected");

  // 7. Old password cannot authenticate.

  await assert.rejects(
    () =>
      loginUser({
        email,
        password: oldPassword,
      }),
    InvalidCredentialsError,
  );

  pass("Previous password cannot authenticate");

  // 8. New password authenticates successfully.

  const newLogin = await loginUser({
    email,
    password: newPassword,
  });

  assert.ok(newLogin.tokens.accessToken);

  pass("Updated password authenticates successfully");

  // 9. Concurrent refresh token reuse.

  const refreshResults =
    await Promise.allSettled([
      rotateRefreshToken(
        newLogin.tokens.refreshToken,
      ),

      rotateRefreshToken(
        newLogin.tokens.refreshToken,
      ),
    ]);

  assert.equal(
    refreshResults.filter(
      (result) => result.status === "fulfilled",
    ).length,
    1,
  );

  assert.equal(
    refreshResults.filter(
      (result) => result.status === "rejected",
    ).length,
    1,
  );

  pass("Concurrent refresh permits only one rotation");

  // 10. Refresh token reuse revokes the session.

  const reusedSession = await getActiveSession(
    newLogin.tokens.sessionId,
    user.id,
  );

  assert.equal(reusedSession, null);

  const revokedSession =
    await prisma.session.findUniqueOrThrow({
      where: {
        id: newLogin.tokens.sessionId,
      },
    });

  assert.equal(
    revokedSession.revocationReason,
    "REFRESH_TOKEN_REUSE",
  );

  pass("Refresh token reuse revokes compromised session");

  // 11. Concurrent global session revocation.

  const currentUser =
    await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });

  assert.ok(currentUser.passwordHash);

  const currentHash = currentUser.passwordHash;

  await Promise.all(
    Array.from(
      { length: 3 },
      () =>
        createSession({
          userId: user.id,
          expectedPasswordHash: currentHash,
        }),
    ),
  );

  const revocations = await Promise.all([
    revokeAllSessions(user.id),
    revokeAllSessions(user.id),
  ]);

  assert.equal(
    revocations.reduce(
      (sum, count) => sum + count,
      0,
    ),
    3,
  );

  pass("Concurrent global revocation avoids double counting");

  // 12. No active sessions or refresh tokens remain.

  const remainingSessions =
    await prisma.session.count({
      where: {
        userId: user.id,
        revokedAt: null,
      },
    });

  const remainingTokens =
    await prisma.refreshToken.count({
      where: {
        session: {
          userId: user.id,
        },
        revokedAt: null,
      },
    });

  assert.equal(remainingSessions, 0);
  assert.equal(remainingTokens, 0);

  pass("All sessions and refresh tokens remain revoked");

  console.log(
    `\n${passed}/12 CONCURRENCY SECURITY TESTS PASSED\n`,
  );
}

async function cleanup(): Promise<void> {
  if (!connected) {
    return;
  }

  try {
    await prisma.user.deleteMany({
      where: { email },
    });
  } finally {
    await disconnectDatabase();
  }
}

run()
  .catch((error: unknown) => {
    console.error(
      "CONCURRENCY SECURITY TEST FAILED:",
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
