
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";

import {
  connectDatabase,
  disconnectDatabase,
  prisma,
} from "../config/database.js";

import {
  createGoogleChallenge,
  consumeGoogleChallenge,
} from "../modules/auth/google-challenge.service.js";

const challengeIds: string[] = [];

async function createTestChallenge() {
  const challenge = await createGoogleChallenge();

  const nonceHash = createHash("sha256")
    .update(challenge.nonce)
    .digest("hex");

  challengeIds.push(nonceHash);

  return {
    ...challenge,
    nonceHash,
  };
}

async function run(): Promise<void> {
  await connectDatabase();

  try {
    const challenge = await createTestChallenge();

    assert.equal(challenge.nonce.length, 64);
    console.log("PASS: Secure nonce generation");

    assert.equal(challenge.binding.length, 64);
    console.log("PASS: Browser binding generation");

    assert.notEqual(
      challenge.nonce,
      challenge.binding,
    );
    console.log("PASS: Independent credentials");

    assert.ok(
      challenge.expiresAt.getTime() > Date.now(),
    );
    console.log("PASS: Challenge expiration");

    const stored =
      await prisma.googleAuthChallenge.findUnique({
        where: {
          nonceHash: challenge.nonceHash,
        },
      });

    assert.ok(stored);
    assert.notEqual(
      stored.nonceHash,
      challenge.nonce,
    );
    assert.notEqual(
      stored.bindingHash,
      challenge.binding,
    );
    console.log("PASS: Hashed credential storage");

    assert.equal(
      await consumeGoogleChallenge(
        challenge.nonce,
        randomBytes(32).toString("hex"),
      ),
      false,
    );
    console.log("PASS: Invalid binding rejected");

    assert.equal(
      await consumeGoogleChallenge(
        challenge.nonce,
        challenge.binding,
      ),
      true,
    );
    console.log("PASS: Valid challenge accepted");

    assert.equal(
      await consumeGoogleChallenge(
        challenge.nonce,
        challenge.binding,
      ),
      false,
    );
    console.log("PASS: Replay attack rejected");

    assert.equal(
      await consumeGoogleChallenge(
        "invalid",
        "invalid",
      ),
      false,
    );
    console.log("PASS: Malformed challenge rejected");

    const expired = await createTestChallenge();

    await prisma.googleAuthChallenge.update({
      where: {
        nonceHash: expired.nonceHash,
      },
      data: {
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    assert.equal(
      await consumeGoogleChallenge(
        expired.nonce,
        expired.binding,
      ),
      false,
    );
    console.log("PASS: Expired challenge rejected");

    const concurrent = await createTestChallenge();

    const results = await Promise.all([
      consumeGoogleChallenge(
        concurrent.nonce,
        concurrent.binding,
      ),
      consumeGoogleChallenge(
        concurrent.nonce,
        concurrent.binding,
      ),
    ]);

    assert.equal(
      results.filter(Boolean).length,
      1,
    );
    console.log("PASS: Concurrent replay rejected");

    console.log("--------------------------------");
    console.log("11/11 SECURITY TESTS PASSED");
    console.log("--------------------------------");
  } finally {
    try {
      await prisma.googleAuthChallenge.deleteMany({
        where: {
          nonceHash: {
            in: challengeIds,
          },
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
