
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
  verifyPassword,
} from "../modules/auth/password.service.js";

import {
  createSession,
  getActiveSession,
} from "../modules/auth/session.service.js";

import {
  changePassword,
  PasswordChangeError,
  PasswordReuseError,
} from "../modules/auth/password-change.service.js";

import {
  createPasswordRecoveryToken,
} from "../modules/auth/password-recovery.service.js";

const email = `password-change-${randomUUID()}@example.test`;

const oldPassword = "NeroBusinessOld2026!";
const newPassword = "NeroBusinessNew2026!";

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
      lastName: "PasswordChangeTest",
      passwordHash: await hashPassword(oldPassword),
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

  console.log("\nNERO BUSINESS");
  console.log("PASSWORD CHANGE SECURITY TESTS\n");

  // 1. Incorrect current password.

  await assert.rejects(
    () => changePassword(
      user.id,
      session.sessionId,
      {
        currentPassword: "IncorrectPassword2026!",
        newPassword,
      },
    ),
    PasswordChangeError,
  );

  pass("Incorrect current password rejected");

  // 2. Weak new password.

  await assert.rejects(
    () => changePassword(
      user.id,
      session.sessionId,
      {
        currentPassword: oldPassword,
        newPassword: "123",
      },
    ),
  );

  pass("Weak password rejected");

  // 3. Password reuse.

  await assert.rejects(
    () => changePassword(
      user.id,
      session.sessionId,
      {
        currentPassword: oldPassword,
        newPassword: oldPassword,
      },
    ),
    PasswordReuseError,
  );

  pass("Current password reuse rejected");

  // 4. Invalid session.

  await assert.rejects(
    () => changePassword(
      user.id,
      randomUUID(),
      {
        currentPassword: oldPassword,
        newPassword,
      },
    ),
    PasswordChangeError,
  );

  pass("Invalid session rejected");

  // 5. Unverified account.

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: null },
  });

  await assert.rejects(
    () => changePassword(
      user.id,
      session.sessionId,
      {
        currentPassword: oldPassword,
        newPassword,
      },
    ),
    PasswordChangeError,
  );

  pass("Unverified account rejected");

  // 6. Inactive account.

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifiedAt: new Date(),
      isActive: false,
    },
  });

  await assert.rejects(
    () => changePassword(
      user.id,
      session.sessionId,
      {
        currentPassword: oldPassword,
        newPassword,
      },
    ),
    PasswordChangeError,
  );

  pass("Inactive account rejected");

  await prisma.user.update({
    where: { id: user.id },
    data: { isActive: true },
  });

  // 7. Failed operations preserve password.

  const unchanged = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
  });

  assert.ok(unchanged.passwordHash);

  assert.equal(
    await verifyPassword(
      oldPassword,
      unchanged.passwordHash,
    ),
    true,
  );

  pass("Failed operations preserve original password");

  const recovery = await createPasswordRecoveryToken(email);

  assert.ok(recovery);

  // 8. Successful password change.

  const result = await changePassword(
    user.id,
    session.sessionId,
    {
      currentPassword: oldPassword,
      newPassword,
    },
  );

  assert.equal(result.success, true);

  pass("Password changed successfully");

  const updated = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
  });

  assert.ok(updated.passwordHash);

  // 9. Previous password rejected.

  assert.equal(
    await verifyPassword(
      oldPassword,
      updated.passwordHash,
    ),
    false,
  );

  pass("Previous password no longer valid");

  // 10. New password accepted.

  assert.equal(
    await verifyPassword(
      newPassword,
      updated.passwordHash,
    ),
    true,
  );

  pass("New password verified successfully");

  // 11. Current session revoked.

  const currentSession = await getActiveSession(
    session.sessionId,
    user.id,
  );

  assert.equal(currentSession, null);

  pass("Current session revoked");

  // 12. Other sessions revoked.

  const otherSession = await getActiveSession(
    secondSession.sessionId,
    user.id,
  );

  assert.equal(otherSession, null);
  assert.equal(result.revokedSessions, 2);

  pass("All previous sessions revoked");

  // 13. Refresh tokens revoked.

  const activeRefreshTokens =
    await prisma.refreshToken.count({
      where: {
        session: {
          userId: user.id,
        },
        revokedAt: null,
      },
    });

  assert.equal(activeRefreshTokens, 0);

  pass("Previous refresh tokens revoked");

  // 14. Recovery tokens invalidated.

  const activeRecoveryTokens =
    await prisma.passwordResetToken.count({
      where: {
        userId: user.id,
        consumedAt: null,
      },
    });

  assert.equal(activeRecoveryTokens, 0);

  pass("Outstanding recovery tokens invalidated");

  // 15. Concurrent password changes.

  const newSession = await createSession({
    userId: user.id,
  });

  const candidateA = "NeroConcurrentPasswordA2026!";
  const candidateB = "NeroConcurrentPasswordB2026!";

  const concurrent = await Promise.allSettled([
    changePassword(
      user.id,
      newSession.sessionId,
      {
        currentPassword: newPassword,
        newPassword: candidateA,
      },
    ),

    changePassword(
      user.id,
      newSession.sessionId,
      {
        currentPassword: newPassword,
        newPassword: candidateB,
      },
    ),
  ]);

  const successful = concurrent.filter(
    (item) => item.status === "fulfilled",
  );

  const rejected = concurrent.filter(
    (item) => item.status === "rejected",
  );

  assert.equal(successful.length, 1);
  assert.equal(rejected.length, 1);

  const finalUser = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
  });

  assert.ok(finalUser.passwordHash);

  const matchesA = await verifyPassword(
    candidateA,
    finalUser.passwordHash,
  );

  const matchesB = await verifyPassword(
    candidateB,
    finalUser.passwordHash,
  );

  assert.notEqual(matchesA, matchesB);

  pass("Concurrent password changes preserve integrity");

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
