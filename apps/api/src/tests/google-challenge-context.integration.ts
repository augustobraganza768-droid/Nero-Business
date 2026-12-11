
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import { env } from "../config/env.js";

import {
  createSession,
  revokeSession,
} from "../modules/auth/session.service.js";

import {
  createGoogleChallenge,
  consumeGoogleChallenge,
  GoogleChallengeError,
  type GoogleChallengeContext,
} from "../modules/auth/google-challenge.service.js";

const email =
  `google-context-${randomUUID()}@example.test`;

const otherEmail =
  `google-context-other-${randomUUID()}@example.test`;

let connected = false;
let passed = 0;

const challengeBindings: string[] = [];

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/12 - ${message}`);
}

async function run(): Promise<void> {
  assert.equal(env.NODE_ENV, "development");

  await connectDatabase();
  connected = true;

  const user = await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "GoogleContextTest",
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  const otherUser = await prisma.user.create({
    data: {
      email: otherEmail,
      firstName: "Nero",
      lastName: "OtherContextTest",
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  const session = await createSession({
    userId: user.id,
  });

  const secondSession = await createSession({
    userId: user.id,
  });

  const otherSession = await createSession({
    userId: otherUser.id,
  });

  const linkContext: GoogleChallengeContext = {
    purpose: "LINK_ACCOUNT",
    userId: user.id,
    sessionId: session.sessionId,
  };

  const reauthContext: GoogleChallengeContext = {
    purpose: "REAUTHENTICATE",
    userId: user.id,
    sessionId: session.sessionId,
  };

  console.log("\nNERO BUSINESS");
  console.log("GOOGLE CHALLENGE CONTEXT TESTS\n");

  // 1. Login challenge compatibility.

  const login = await createGoogleChallenge();

  challengeBindings.push(login.binding);

  assert.equal(
    await consumeGoogleChallenge(
      login.nonce,
      login.binding,
    ),
    true,
  );

  pass("Existing Google login remains compatible");

  // 2. Login challenge cannot be reused.

  assert.equal(
    await consumeGoogleChallenge(
      login.nonce,
      login.binding,
    ),
    false,
  );

  pass("Consumed challenge cannot be reused");

  // 3. Create contextual challenge.

  const link = await createGoogleChallenge(
    linkContext,
  );

  challengeBindings.push(link.binding);

  assert.equal(link.nonce.length, 64);
  assert.equal(link.binding.length, 64);

  pass("Account linking challenge created");

  // 4. Linking challenge cannot authorize login.

  assert.equal(
    await consumeGoogleChallenge(
      link.nonce,
      link.binding,
    ),
    false,
  );

  pass("Linking challenge cannot authorize login");

  // 5. Challenge purpose isolation.

  assert.equal(
    await consumeGoogleChallenge(
      link.nonce,
      link.binding,
      reauthContext,
    ),
    false,
  );

  pass("Challenge purposes remain isolated");

  // 6. Different user rejected.

  assert.equal(
    await consumeGoogleChallenge(
      link.nonce,
      link.binding,
      {
        purpose: "LINK_ACCOUNT",
        userId: otherUser.id,
        sessionId: otherSession.sessionId,
      },
    ),
    false,
  );

  pass("Different user rejected");

  // 7. Different session rejected.

  assert.equal(
    await consumeGoogleChallenge(
      link.nonce,
      link.binding,
      {
        purpose: "LINK_ACCOUNT",
        userId: user.id,
        sessionId: secondSession.sessionId,
      },
    ),
    false,
  );

  pass("Different session rejected");

  // 8. Invalid binding rejected.

  assert.equal(
    await consumeGoogleChallenge(
      link.nonce,
      "a".repeat(64),
      linkContext,
    ),
    false,
  );

  pass("Invalid browser binding rejected");

  // 9. Correct context accepted.

  assert.equal(
    await consumeGoogleChallenge(
      link.nonce,
      link.binding,
      linkContext,
    ),
    true,
  );

  pass("Correct linking context accepted");

  // 10. Concurrent challenge consumption.

  const concurrentChallenge =
    await createGoogleChallenge(reauthContext);

  challengeBindings.push(
    concurrentChallenge.binding,
  );

  const concurrent = await Promise.all([
    consumeGoogleChallenge(
      concurrentChallenge.nonce,
      concurrentChallenge.binding,
      reauthContext,
    ),
    consumeGoogleChallenge(
      concurrentChallenge.nonce,
      concurrentChallenge.binding,
      reauthContext,
    ),
  ]);

  assert.equal(
    concurrent.filter(Boolean).length,
    1,
  );

  pass("Concurrent consumption permits only one use");

  // 11. Revoked session cannot consume challenge.

  const revokedChallenge =
    await createGoogleChallenge(linkContext);

  challengeBindings.push(
    revokedChallenge.binding,
  );

  await revokeSession(
    session.sessionId,
    user.id,
    "SECURITY_TEST",
  );

  assert.equal(
    await consumeGoogleChallenge(
      revokedChallenge.nonce,
      revokedChallenge.binding,
      linkContext,
    ),
    false,
  );

  pass("Revoked session cannot consume challenge");

  // 12. Revoked session cannot create challenge.

  await assert.rejects(
    () => createGoogleChallenge(linkContext),
    GoogleChallengeError,
  );

  pass("Revoked session cannot create challenge");

  console.log(
    `\n${passed}/12 SECURITY TESTS PASSED\n`,
  );
}

async function cleanup(): Promise<void> {
  if (!connected) {
    return;
  }

  try {
    const { createHash } =
      await import("node:crypto");

    const bindingHashes = challengeBindings.map(
      (binding) =>
        createHash("sha256")
          .update(binding)
          .digest("hex"),
    );

    await prisma.googleAuthChallenge.deleteMany({
      where: {
        bindingHash: {
          in: bindingHashes,
        },
      },
    });

    await prisma.user.deleteMany({
      where: {
        email: {
          in: [email, otherEmail],
        },
      },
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
