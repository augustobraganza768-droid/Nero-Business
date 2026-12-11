
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import { env } from "../config/env.js";

import {
  assertLoginAllowed,
  recordFailedLogin,
  clearLoginFailures,
  getLoginProtectionStatus,
  LoginTemporarilyLockedError,
} from "../modules/auth/login-protection.service.js";

const email = `protection-${randomUUID()}@example.test`;

const secondEmail =
  `protection-${randomUUID()}@example.test`;

const identifierHash = createHmac(
  "sha256",
  env.JWT_ACCESS_SECRET,
)
  .update("nero-login-protection:")
  .update(email)
  .digest("hex");

let passed = 0;
let connected = false;

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/15 - ${message}`);
}

async function run(): Promise<void> {
  assert.equal(env.NODE_ENV, "development");

  await connectDatabase();
  connected = true;

  console.log("\nNERO BUSINESS");
  console.log("BRUTE FORCE PROTECTION TESTS\n");

  // 1. Initial protection status

  const initial = await getLoginProtectionStatus(email);

  assert.equal(initial.failedAttempts, 0);
  assert.equal(initial.isLocked, false);

  pass("Initial protection status correct");

  // 2. Initial login allowed

  await assertLoginAllowed(email);

  pass("Initial authentication allowed");

  // 3. Failed attempt recorded

  await recordFailedLogin(email);

  const first = await getLoginProtectionStatus(email);

  assert.equal(first.failedAttempts, 1);

  pass("Failed login recorded");

  // 4. Identifier stored securely

  const stored =
    await prisma.loginProtection.findUniqueOrThrow({
      where: { identifierHash },
    });

  assert.match(
    stored.identifierHash,
    /^[a-f0-9]{64}$/,
  );

  assert.notEqual(stored.identifierHash, email);

  pass("Identifier protected using HMAC-SHA-256");

  // 5. Email normalization

  const normalized =
    await getLoginProtectionStatus(
      ` ${email.toUpperCase()} `,
    );

  assert.equal(normalized.failedAttempts, 1);

  pass("Email normalization enforced");

  // 6. Four failed attempts

  for (let i = 0; i < 3; i++) {
    await recordFailedLogin(email);
  }

  const fourth = await getLoginProtectionStatus(email);

  assert.equal(fourth.failedAttempts, 4);
  assert.equal(fourth.isLocked, false);

  pass("Four failed attempts remain unlocked");

  // 7. Fifth attempt activates lock

  await recordFailedLogin(email);

  const locked = await getLoginProtectionStatus(email);

  assert.equal(locked.failedAttempts, 5);
  assert.equal(locked.isLocked, true);
  assert.ok(locked.lockedUntil);

  pass("Fifth failed attempt activates lock");

  // 8. Locked authentication rejected

  await assert.rejects(
    () => assertLoginAllowed(email),
    LoginTemporarilyLockedError,
  );

  pass("Locked authentication rejected");

  // 9. Additional attempts do not extend lock

  await recordFailedLogin(email);
  await recordFailedLogin(email);

  const unchanged =
    await getLoginProtectionStatus(email);

  assert.equal(unchanged.failedAttempts, 5);

  assert.equal(
    unchanged.lockedUntil?.getTime(),
    locked.lockedUntil.getTime(),
  );

  pass("Additional attempts do not extend lock");

  // 10. Independent identifiers

  await assertLoginAllowed(secondEmail);

  const independent =
    await getLoginProtectionStatus(secondEmail);

  assert.equal(independent.failedAttempts, 0);
  assert.equal(independent.isLocked, false);

  pass("Independent identifiers remain isolated");

  // 11. Expired lock

  await prisma.loginProtection.update({
    where: { identifierHash },
    data: {
      lockedUntil: new Date(Date.now() - 1000),
    },
  });

  await assertLoginAllowed(email);

  const expired =
    await getLoginProtectionStatus(email);

  assert.equal(expired.isLocked, false);
  assert.equal(expired.failedAttempts, 0);

  pass("Expired lock automatically releases account");

  // 12. Counter resets after expiration

  await recordFailedLogin(email);

  const restarted =
    await getLoginProtectionStatus(email);

  assert.equal(restarted.failedAttempts, 1);
  assert.equal(restarted.isLocked, false);

  pass("Counter restarts after lock expiration");

  // 13. Successful authentication clears failures

  await clearLoginFailures(email);

  const cleared =
    await getLoginProtectionStatus(email);

  assert.equal(cleared.failedAttempts, 0);
  assert.equal(cleared.isLocked, false);

  pass("Failure counter successfully cleared");

  // 14. Expired attempt window

  await recordFailedLogin(email);
  await recordFailedLogin(email);

  await prisma.loginProtection.update({
    where: { identifierHash },
    data: {
      windowStartedAt: new Date(
        Date.now() - 16 * 60 * 1000,
      ),
    },
  });

  await recordFailedLogin(email);

  const newWindow =
    await getLoginProtectionStatus(email);

  assert.equal(newWindow.failedAttempts, 1);
  assert.equal(newWindow.isLocked, false);

  pass("Expired attempt window resets counter");

  // 15. Concurrent failed attempts

  await clearLoginFailures(email);

  await Promise.all(
    Array.from(
      { length: 10 },
      () => recordFailedLogin(email),
    ),
  );

  const concurrent =
    await getLoginProtectionStatus(email);

  assert.equal(concurrent.failedAttempts, 5);
  assert.equal(concurrent.isLocked, true);
  assert.ok(concurrent.lockedUntil);

  pass("Concurrent failures preserve counter integrity");

  console.log(
    `\n${passed}/15 SECURITY TESTS PASSED\n`,
  );
}

async function cleanup(): Promise<void> {
  if (!connected) {
    return;
  }

  try {
    await clearLoginFailures(email);
    await clearLoginFailures(secondEmail);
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
