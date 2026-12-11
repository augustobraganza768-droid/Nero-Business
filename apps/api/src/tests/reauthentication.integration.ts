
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
  revokeSession,
} from "../modules/auth/session.service.js";

import {
  reauthenticateUser,
  ReauthenticationError,
} from "../modules/auth/reauthentication.service.js";

import {
  hasRecentAuthentication,
  assertRecentAuthentication,
  RecentAuthenticationRequiredError,
  RECENT_AUTHENTICATION_MAX_AGE_MS,
} from "../modules/auth/recent-authentication.service.js";

const email =
  `reauthentication-${randomUUID()}@example.test`;

const password = "NeroBusinessSecurity2026!";

let connected = false;
let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/15 - ${message}`);
}

async function run(): Promise<void> {
  assert.equal(env.NODE_ENV, "development");

  await connectDatabase();
  connected = true;

  const user = await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "ReauthenticationTest",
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

  const context = {
    userId: user.id,
    sessionId: session.sessionId,
  };

  const secondContext = {
    userId: user.id,
    sessionId: secondSession.sessionId,
  };

  console.log("\nNERO BUSINESS");
  console.log("REAUTHENTICATION SECURITY TESTS\n");

  // 1. New session is recently authenticated.

  assert.equal(
    await hasRecentAuthentication(context),
    true,
  );

  pass("New session recognized as recent");

  // 2. Unknown session rejected.

  assert.equal(
    await hasRecentAuthentication({
      userId: user.id,
      sessionId: randomUUID(),
    }),
    false,
  );

  pass("Unknown session rejected");

  // 3. Session ownership enforced.

  assert.equal(
    await hasRecentAuthentication({
      userId: randomUUID(),
      sessionId: session.sessionId,
    }),
    false,
  );

  pass("Session ownership enforced");

  // 4. Expired authentication window.

  const oldDate = new Date(
    Date.now() -
      RECENT_AUTHENTICATION_MAX_AGE_MS -
      60_000,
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

  assert.equal(
    await hasRecentAuthentication(context),
    false,
  );

  pass("Expired authentication window rejected");

  // 5. Sensitive operation protection.

  await assert.rejects(
    () => assertRecentAuthentication(context),
    RecentAuthenticationRequiredError,
  );

  pass("Sensitive operation guard enforced");

  // 6. Incorrect password.

  await assert.rejects(
    () => reauthenticateUser(
      user.id,
      session.sessionId,
      {
        password: "IncorrectPassword2026!",
      },
    ),
    ReauthenticationError,
  );

  pass("Incorrect password rejected");

  // 7. Invalid session.

  await assert.rejects(
    () => reauthenticateUser(
      user.id,
      randomUUID(),
      { password },
    ),
    ReauthenticationError,
  );

  pass("Invalid session cannot reauthenticate");

  // 8. Unverified account.

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: null },
  });

  await assert.rejects(
    () => reauthenticateUser(
      user.id,
      session.sessionId,
      { password },
    ),
    ReauthenticationError,
  );

  pass("Unverified account rejected");

  // 9. Inactive account.

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifiedAt: new Date(),
      isActive: false,
    },
  });

  await assert.rejects(
    () => reauthenticateUser(
      user.id,
      session.sessionId,
      { password },
    ),
    ReauthenticationError,
  );

  pass("Inactive account rejected");

  await prisma.user.update({
    where: { id: user.id },
    data: { isActive: true },
  });

  // 10. Failed attempts preserve session state.

  const unchangedSession =
    await prisma.session.findUniqueOrThrow({
      where: {
        id: session.sessionId,
      },
    });

  assert.equal(
    unchangedSession.reauthenticatedAt,
    null,
  );

  pass("Failed attempts preserve authentication state");

  // 11. Successful reauthentication.

  const result = await reauthenticateUser(
    user.id,
    session.sessionId,
    { password },
  );

  assert.equal(result.success, true);

  assert.equal(
    await hasRecentAuthentication(context),
    true,
  );

  pass("Successful reauthentication");

  // 12. Five-minute authorization window.

  assert.equal(
    result.validUntil.getTime() -
      result.reauthenticatedAt.getTime(),
    RECENT_AUTHENTICATION_MAX_AGE_MS,
  );

  const updatedSession =
    await prisma.session.findUniqueOrThrow({
      where: {
        id: session.sessionId,
      },
    });

  assert.ok(updatedSession.reauthenticatedAt);

  assert.equal(
    updatedSession.reauthenticatedAt.getTime(),
    result.reauthenticatedAt.getTime(),
  );

  assert.equal(
    updatedSession.expiresAt.getTime(),
    unchangedSession.expiresAt.getTime(),
  );

  pass("Authentication renewed without extending session");

  // 13. Independent device protection.

  assert.equal(
    await hasRecentAuthentication(secondContext),
    false,
  );

  pass("Other devices remain independently protected");

  // 14. Expired reauthentication window.

  await prisma.session.update({
    where: {
      id: session.sessionId,
    },
    data: {
      reauthenticatedAt: oldDate,
    },
  });

  assert.equal(
    await hasRecentAuthentication(context),
    false,
  );

  pass("Reauthentication window expires correctly");

  // 15. Revoked session protection.

  await revokeSession(
    session.sessionId,
    user.id,
    "SECURITY_TEST",
  );

  assert.equal(
    await hasRecentAuthentication(context),
    false,
  );

  await assert.rejects(
    () => reauthenticateUser(
      user.id,
      session.sessionId,
      { password },
    ),
    ReauthenticationError,
  );

  pass("Revoked session cannot reauthenticate");

  console.log(
    `\n${passed}/15 SECURITY TESTS PASSED\n`,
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
