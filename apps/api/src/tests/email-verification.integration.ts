
import assert from "node:assert/strict";

import {
  randomUUID,
  createHash,
} from "node:crypto";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  createEmailVerificationToken,
  verifyEmailToken,
  EmailVerificationError,
} from "../modules/auth/email-verification.service.js";

const testEmails: string[] = [];

let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`PASS: ${message}`);
}

async function createTestUser() {
  const email =
    `verification-${randomUUID()}@example.com`;

  testEmails.push(email);

  return prisma.user.create({
    data: {
      email,
      firstName: "Verification",
      lastName: "Test",
      isActive: true,
    },
  });
}

async function run(): Promise<void> {
  await connectDatabase();

  try {
    const user = await createTestUser();

    assert.equal(user.emailVerifiedAt, null);
    pass("New email is unverified");

    const first =
      await createEmailVerificationToken(user.id);

    assert.match(first.token, /^[a-f0-9]{64}$/);
    pass("Secure token generated");

    assert.ok(first.expiresAt > new Date());
    pass("Token expiration configured");

    const tokenHash = createHash("sha256")
      .update(first.token)
      .digest("hex");

    const stored =
      await prisma.emailVerificationToken.findUnique({
        where: { tokenHash },
      });

    assert.ok(stored);
    assert.notEqual(stored.tokenHash, first.token);
    pass("Token stored as hash");

    await assert.rejects(
      () => verifyEmailToken("invalid"),
      EmailVerificationError,
    );
    pass("Malformed token rejected");

    const second =
      await createEmailVerificationToken(user.id);

    await assert.rejects(
      () => verifyEmailToken(first.token),
      EmailVerificationError,
    );
    pass("Previous token invalidated");

    const result =
      await verifyEmailToken(second.token);

    assert.equal(result.success, true);
    pass("Valid token accepted");

    const verifiedUser =
      await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });

    assert.ok(verifiedUser.emailVerifiedAt);
    pass("Email marked as verified");

    await assert.rejects(
      () => verifyEmailToken(second.token),
      EmailVerificationError,
    );
    pass("Token replay rejected");

    await assert.rejects(
      () => createEmailVerificationToken(user.id),
      EmailVerificationError,
    );
    pass("Verified account cannot request token");

    const expiredUser = await createTestUser();

    const expired =
      await createEmailVerificationToken(
        expiredUser.id,
      );

    await prisma.emailVerificationToken.updateMany({
      where: {
        userId: expiredUser.id,
      },
      data: {
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    await assert.rejects(
      () => verifyEmailToken(expired.token),
      EmailVerificationError,
    );
    pass("Expired token rejected");

    const concurrentUser = await createTestUser();

    const concurrent =
      await createEmailVerificationToken(
        concurrentUser.id,
      );

    const attempts = await Promise.allSettled([
      verifyEmailToken(concurrent.token),
      verifyEmailToken(concurrent.token),
    ]);

    assert.equal(
      attempts.filter(
        (item) => item.status === "fulfilled",
      ).length,
      1,
    );

    pass("Concurrent replay rejected");

    console.log("--------------------------------");
    console.log(`${passed}/12 SECURITY TESTS PASSED`);
    console.log("--------------------------------");

  } finally {
    try {
      await prisma.user.deleteMany({
        where: {
          email: { in: testEmails },
        },
      });
    } finally {
      await disconnectDatabase();
    }
  }
}

run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
