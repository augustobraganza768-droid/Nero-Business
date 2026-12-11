
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  createSession,
  getActiveSession,
  revokeSession,
} from "../modules/auth/session.service.js";

import {
  rotateRefreshToken,
} from "../modules/auth/refresh.service.js";

import {
  generateRefreshToken,
  hashRefreshToken,
  verifyAccessToken,
} from "../modules/auth/token.service.js";

async function main(): Promise<void> {
  const userId = randomUUID();

  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Refresh Security Tests");
    console.log("----------------------------------------");

    await prisma.user.create({
      data: {
        id: userId,
        email: `${userId}@example.com`,
        firstName: "Refresh",
        lastName: "Test",
        isActive: true,
      },
    });

    const original = await createSession({
      userId,
    });

    // Test 1: Successful token rotation

    const rotated = await rotateRefreshToken(
      original.refreshToken,
    );

    assert.notEqual(
      rotated.refreshToken,
      original.refreshToken,
    );

    assert.equal(
      rotated.sessionId,
      original.sessionId,
    );

    console.log("PASS 01: Refresh token rotated");

    // Test 2: Previous token consumed

    const previousToken =
      await prisma.refreshToken.findUniqueOrThrow({
        where: {
          tokenHash: hashRefreshToken(
            original.refreshToken,
          ),
        },
      });

    assert.ok(previousToken.consumedAt);

    console.log("PASS 02: Previous token consumed");

    // Test 3: Replacement token stored

    const replacement =
      await prisma.refreshToken.findUniqueOrThrow({
        where: {
          tokenHash: hashRefreshToken(
            rotated.refreshToken,
          ),
        },
      });

    assert.equal(replacement.consumedAt, null);
    assert.equal(replacement.revokedAt, null);

    assert.equal(
      replacement.sessionId,
      original.sessionId,
    );

    console.log("PASS 03: Replacement token stored");

    // Test 4: New access token verified

    const payload = await verifyAccessToken(
      rotated.accessToken,
    );

    assert.equal(payload.userId, userId);

    assert.equal(
      payload.sessionId,
      original.sessionId,
    );

    assert.notEqual(
      rotated.accessToken,
      original.accessToken,
    );

    console.log("PASS 04: New access token verified");

    // Test 5: Absolute session expiration

    assert.equal(
      rotated.expiresAt.getTime(),
      original.expiresAt.getTime(),
    );

    assert.equal(
      replacement.expiresAt.getTime(),
      original.expiresAt.getTime(),
    );

    console.log("PASS 05: Absolute expiration preserved");

    // Test 6: Unknown token rejected

    await assert.rejects(
      () => rotateRefreshToken(generateRefreshToken()),
      /Invalid refresh token/,
    );

    console.log("PASS 06: Unknown token rejected");

    // Test 7: Malformed token rejected

    await assert.rejects(
      () => rotateRefreshToken("invalid-token"),
      /Invalid refresh token/,
    );

    console.log("PASS 07: Malformed token rejected");

    // Test 8: Token reuse detected

    await assert.rejects(
      () => rotateRefreshToken(original.refreshToken),
      /Refresh token reuse detected/,
    );

    console.log("PASS 08: Token reuse detected");

    // Test 9: Security revocation persisted

    const compromisedSession =
      await prisma.session.findUniqueOrThrow({
        where: {
          id: original.sessionId,
        },
      });

    assert.ok(compromisedSession.revokedAt);

    assert.equal(
      compromisedSession.revocationReason,
      "REFRESH_TOKEN_REUSE",
    );

    assert.equal(
      await getActiveSession(
        original.sessionId,
        userId,
      ),
      null,
    );

    console.log("PASS 09: Security revocation persisted");

    // Test 10: All compromised tokens revoked

    const remainingTokens =
      await prisma.refreshToken.count({
        where: {
          sessionId: original.sessionId,
          revokedAt: null,
        },
      });

    assert.equal(remainingTokens, 0);

    await assert.rejects(
      () => rotateRefreshToken(rotated.refreshToken),
      /Invalid refresh token/,
    );

    console.log("PASS 10: Compromised tokens revoked");

    // Test 11: Expired session rejected

    const expired = await createSession({
      userId,
    });

    await prisma.session.update({
      where: {
        id: expired.sessionId,
      },
      data: {
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    await assert.rejects(
      () => rotateRefreshToken(expired.refreshToken),
      /Invalid refresh token/,
    );

    console.log("PASS 11: Expired session rejected");

    // Test 12: Expired refresh token rejected

    const expiredToken = await createSession({
      userId,
    });

    await prisma.refreshToken.update({
      where: {
        tokenHash: hashRefreshToken(
          expiredToken.refreshToken,
        ),
      },
      data: {
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    await assert.rejects(
      () => rotateRefreshToken(
        expiredToken.refreshToken,
      ),
      /Invalid refresh token/,
    );

    console.log("PASS 12: Expired refresh token rejected");

    // Test 13: Revoked session rejected

    const revoked = await createSession({
      userId,
    });

    await revokeSession(
      revoked.sessionId,
      userId,
    );

    await assert.rejects(
      () => rotateRefreshToken(revoked.refreshToken),
      /Invalid refresh token/,
    );

    console.log("PASS 13: Revoked session rejected");

    // Test 14: Concurrent refresh protection

    const concurrent = await createSession({
      userId,
    });

    const results = await Promise.allSettled([
      rotateRefreshToken(concurrent.refreshToken),
      rotateRefreshToken(concurrent.refreshToken),
    ]);

    const successful = results.filter(
      (result) => result.status === "fulfilled",
    );

    const rejected = results.filter(
      (result) => result.status === "rejected",
    );

    assert.equal(successful.length, 1);
    assert.equal(rejected.length, 1);

    const concurrentSession =
      await prisma.session.findUniqueOrThrow({
        where: {
          id: concurrent.sessionId,
        },
      });

    assert.ok(concurrentSession.revokedAt);

    assert.equal(
      concurrentSession.revocationReason,
      "REFRESH_TOKEN_REUSE",
    );

    assert.equal(
      await prisma.refreshToken.count({
        where: {
          sessionId: concurrent.sessionId,
          revokedAt: null,
        },
      }),
      0,
    );

    console.log("PASS 14: Concurrent refresh protection");

    // Test 15: Inactive user rejected

    const inactive = await createSession({
      userId,
    });

    await prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        isActive: false,
      },
    });

    await assert.rejects(
      () => rotateRefreshToken(inactive.refreshToken),
      /Invalid refresh token/,
    );

    console.log("PASS 15: Inactive user rejected");

    console.log("----------------------------------------");
    console.log("ALL 15 REFRESH SECURITY TESTS PASSED");
    console.log("----------------------------------------");

  } catch (error) {
    console.error("Refresh security tests failed:", error);
    process.exitCode = 1;

  } finally {
    try {
      await prisma.user.deleteMany({
        where: {
          id: userId,
        },
      });

      console.log("Temporary test data removed");

    } catch (error) {
      console.error("Test cleanup failed:", error);
      process.exitCode = 1;

    } finally {
      await disconnectDatabase();
    }
  }
}

void main();
