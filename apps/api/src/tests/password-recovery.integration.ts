
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  createPasswordRecoveryToken,
  resetPassword,
  PasswordRecoveryError,
} from "../modules/auth/password-recovery.service.js";

import {
  hashPassword,
  verifyPassword,
} from "../modules/auth/password.service.js";

import {
  createSession,
  getActiveSession,
} from "../modules/auth/session.service.js";

const email = `recovery-${randomUUID()}@example.test`;

const oldPassword = "NeroBusinessOld2026!";
const newPassword = "NeroBusinessNew2026!";

let passed = 0;
let connected = false;

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/15 - ${message}`);
}

async function run(): Promise<void> {
  await connectDatabase();
  connected = true;

  console.log("\nNERO BUSINESS");
  console.log("PASSWORD RECOVERY SECURITY TESTS\n");

  const user = await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "RecoveryTest",
      passwordHash: await hashPassword(oldPassword),
      isActive: true,
    },
  });

  // 1. Unknown account

  const unknown = await createPasswordRecoveryToken(
    `unknown-${randomUUID()}@example.test`,
  );

  assert.equal(unknown, null);
  pass("Unknown account rejected");

  // 2. Unverified account

  const unverified =
    await createPasswordRecoveryToken(email);

  assert.equal(unverified, null);
  pass("Unverified account rejected");

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });

  // 3. Inactive account

  await prisma.user.update({
    where: { id: user.id },
    data: { isActive: false },
  });

  assert.equal(
    await createPasswordRecoveryToken(email),
    null,
  );

  pass("Inactive account rejected");

  await prisma.user.update({
    where: { id: user.id },
    data: { isActive: true },
  });

  // 4. Passwordless account

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: null },
  });

  assert.equal(
    await createPasswordRecoveryToken(email),
    null,
  );

  pass("Passwordless account rejected");

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(oldPassword),
    },
  });

  // 5. Secure token generation

  const first =
    await createPasswordRecoveryToken(email);

  assert.ok(first);
  assert.match(first.token, /^[a-f0-9]{64}$/);

  pass("Cryptographically secure token generated");

  // 6. Token expiration

  const remainingTime =
    first.expiresAt.getTime() - Date.now();

  assert.ok(remainingTime > 0);
  assert.ok(remainingTime <= 15 * 60 * 1000);

  pass("Token expiration configured");

  // 7. Hashed token storage

  const tokenHash = createHash("sha256")
    .update(first.token)
    .digest("hex");

  const stored =
    await prisma.passwordResetToken.findUniqueOrThrow({
      where: { tokenHash },
    });

  assert.notEqual(stored.tokenHash, first.token);

  pass("Recovery token stored as SHA-256 hash");

  // 8. Previous token invalidation

  const second =
    await createPasswordRecoveryToken(email);

  assert.ok(second);

  await assert.rejects(
    () => resetPassword(first.token, newPassword),
    PasswordRecoveryError,
  );

  pass("Previous recovery token invalidated");

  // 9. Malformed token

  await assert.rejects(
    () => resetPassword("invalid-token", newPassword),
    PasswordRecoveryError,
  );

  pass("Malformed token rejected");

  // 10. Expired token

  const secondHash = createHash("sha256")
    .update(second.token)
    .digest("hex");

  await prisma.passwordResetToken.update({
    where: { tokenHash: secondHash },
    data: {
      expiresAt: new Date(Date.now() - 1000),
    },
  });

  await assert.rejects(
    () => resetPassword(second.token, newPassword),
    PasswordRecoveryError,
  );

  pass("Expired token rejected");

  // Create active sessions

  const sessionOne = await createSession({
    userId: user.id,
  });

  const sessionTwo = await createSession({
    userId: user.id,
  });

  const recovery =
    await createPasswordRecoveryToken(email);

  assert.ok(recovery);

  // 11. Weak password

  await assert.rejects(
    () => resetPassword(recovery.token, "123"),
  );

  pass("Weak password rejected");

  // 12. Successful password reset

  const result = await resetPassword(
    recovery.token,
    newPassword,
  );

  assert.equal(result.success, true);

  pass("Password reset successful");

  // 13. Password replacement

  const updatedUser =
    await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });

  assert.ok(updatedUser.passwordHash);

  assert.equal(
    await verifyPassword(
      newPassword,
      updatedUser.passwordHash,
    ),
    true,
  );

  assert.equal(
    await verifyPassword(
      oldPassword,
      updatedUser.passwordHash,
    ),
    false,
  );

  pass("Old password replaced securely");

  // 14. Session and refresh token revocation

  const activeOne = await getActiveSession(
    sessionOne.sessionId,
    user.id,
  );

  const activeTwo = await getActiveSession(
    sessionTwo.sessionId,
    user.id,
  );

  assert.ok(!activeOne);
  assert.ok(!activeTwo);

  const remainingRefreshTokens =
    await prisma.refreshToken.count({
      where: {
        session: { userId: user.id },
        revokedAt: null,
      },
    });

  assert.equal(remainingRefreshTokens, 0);

  pass("Previous sessions and refresh tokens revoked");

  // 15. Token replay and concurrent reset protection

  await assert.rejects(
    () => resetPassword(recovery.token, newPassword),
    PasswordRecoveryError,
  );

  const concurrent =
    await createPasswordRecoveryToken(email);

  assert.ok(concurrent);

  const attempts = await Promise.allSettled([
    resetPassword(concurrent.token, newPassword),
    resetPassword(concurrent.token, newPassword),
  ]);

  assert.equal(
    attempts.filter(
      (attempt) => attempt.status === "fulfilled",
    ).length,
    1,
  );

  const rejected = attempts.find(
    (attempt) => attempt.status === "rejected",
  );

  assert.ok(rejected);
  assert.ok(rejected.reason instanceof PasswordRecoveryError);

  pass("Token replay and concurrent reuse prevented");

  console.log(
    `\n${passed}/15 SECURITY TESTS PASSED\n`,
  );
}

async function cleanup(): Promise<void> {
  if (!connected) return;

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
