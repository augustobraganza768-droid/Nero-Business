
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
  listActiveSessions,
  revokeSession,
  revokeAllSessions,
} from "../modules/auth/session.service.js";

import {
  verifyAccessToken,
  hashRefreshToken,
} from "../modules/auth/token.service.js";

async function main(): Promise<void> {
  const userId = randomUUID();
  const outsiderId = randomUUID();

  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Session Integration Tests");
    console.log("----------------------------------------");

    // Create temporary test users

    await prisma.user.createMany({
      data: [
        {
          id: userId,
          email: `${userId}@example.com`,
          firstName: "Session",
          lastName: "Test",
          isActive: true,
        },
        {
          id: outsiderId,
          email: `${outsiderId}@example.com`,
          firstName: "Outsider",
          lastName: "Test",
          isActive: true,
        },
      ],
    });

    // Test 1: Create session

    const firstSession = await createSession({
      userId,
      ipAddress: "127.0.0.1",
      userAgent: "Nero Integration Test",
    });

    assert.ok(firstSession.sessionId);
    assert.ok(firstSession.accessToken);
    assert.ok(firstSession.refreshToken);

    console.log("PASS 01: Session created");

    // Test 2: Access token identity

    const payload = await verifyAccessToken(
      firstSession.accessToken,
    );

    assert.equal(payload.userId, userId);

    assert.equal(
      payload.sessionId,
      firstSession.sessionId,
    );

    console.log("PASS 02: Access token identity verified");

    // Test 3: Refresh token stored securely

    const storedToken =
      await prisma.refreshToken.findUnique({
        where: {
          tokenHash: hashRefreshToken(
            firstSession.refreshToken,
          ),
        },
      });

    assert.ok(storedToken);

    assert.notEqual(
      storedToken.tokenHash,
      firstSession.refreshToken,
    );

    assert.equal(
      storedToken.sessionId,
      firstSession.sessionId,
    );

    console.log("PASS 03: Refresh token stored securely");

    // Test 4: Active session lookup

    const activeSession = await getActiveSession(
      firstSession.sessionId,
      userId,
    );

    assert.ok(activeSession);

    console.log("PASS 04: Active session found");

    // Test 5: Session ownership

    const unauthorizedSession = await getActiveSession(
      firstSession.sessionId,
      outsiderId,
    );

    assert.equal(unauthorizedSession, null);

    console.log("PASS 05: Session ownership enforced");

    // Test 6: Multiple sessions

    const secondSession = await createSession({
      userId,
      userAgent: "Second Device",
    });

    const sessions = await listActiveSessions(userId);

    assert.equal(sessions.length, 2);

    assert.notEqual(
      firstSession.sessionId,
      secondSession.sessionId,
    );

    console.log("PASS 06: Multiple sessions supported");

    // Test 7: Unauthorized revocation

    const unauthorizedRevocation = await revokeSession(
      firstSession.sessionId,
      outsiderId,
    );

    assert.equal(unauthorizedRevocation, false);

    assert.ok(
      await getActiveSession(
        firstSession.sessionId,
        userId,
      ),
    );

    console.log("PASS 07: Unauthorized revocation rejected");

    // Test 8: Revoke session

    const revoked = await revokeSession(
      firstSession.sessionId,
      userId,
    );

    assert.equal(revoked, true);

    assert.equal(
      await getActiveSession(
        firstSession.sessionId,
        userId,
      ),
      null,
    );

    console.log("PASS 08: Session revoked");

    // Test 9: Refresh token revocation

    const revokedToken =
      await prisma.refreshToken.findUniqueOrThrow({
        where: {
          id: storedToken.id,
        },
      });

    assert.ok(revokedToken.revokedAt);

    console.log("PASS 09: Refresh token revoked");

    // Test 10: Expired session

    const expiredSession = await createSession({
      userId,
    });

    await prisma.session.update({
      where: {
        id: expiredSession.sessionId,
      },
      data: {
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    assert.equal(
      await getActiveSession(
        expiredSession.sessionId,
        userId,
      ),
      null,
    );

    console.log("PASS 10: Expired session rejected");

    // Test 11: Revoke all sessions

    const revokedCount = await revokeAllSessions(userId);

    assert.equal(revokedCount, 2);

    assert.equal(
      (await listActiveSessions(userId)).length,
      0,
    );

    const unrevokedTokens =
      await prisma.refreshToken.count({
        where: {
          session: { userId },
          revokedAt: null,
        },
      });

    assert.equal(unrevokedTokens, 0);

    console.log("PASS 11: All sessions revoked");

    // Test 12: Inactive user protection

    await prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        isActive: false,
      },
    });

    await assert.rejects(() =>
      createSession({ userId }),
    );

    console.log("PASS 12: Inactive user rejected");

    console.log("----------------------------------------");
    console.log("ALL 12 SESSION INTEGRATION TESTS PASSED");
    console.log("----------------------------------------");

  } catch (error) {
    console.error("Session integration tests failed:", error);
    process.exitCode = 1;

  } finally {
    try {
      await prisma.user.deleteMany({
        where: {
          id: {
            in: [userId, outsiderId],
          },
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

