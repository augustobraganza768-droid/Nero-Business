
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
} from "../modules/auth/session.service.js";

import {
  logoutUser,
  logoutAllDevices,
  logoutDevice,
  getUserDevices,
  SessionNotFoundError,
} from "../modules/auth/logout.service.js";

import {
  rotateRefreshToken,
} from "../modules/auth/refresh.service.js";

async function main(): Promise<void> {
  const userId = randomUUID();
  const outsiderId = randomUUID();

  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Logout Security Tests");
    console.log("----------------------------------------");

    await prisma.user.createMany({
      data: [
        {
          id: userId,
          email: `${userId}@example.com`,
          firstName: "Logout",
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

    const desktop = await createSession({
      userId,
      userAgent: "Desktop",
      ipAddress: "127.0.0.1",
    });

    const mobile = await createSession({
      userId,
      userAgent: "Mobile",
    });

    const tablet = await createSession({
      userId,
      userAgent: "Tablet",
    });

    const outsider = await createSession({
      userId: outsiderId,
    });

    // Test 1: Active devices listed

    const devices = await getUserDevices(
      userId,
      desktop.sessionId,
    );

    assert.equal(devices.length, 3);

    console.log("PASS 01: Active devices listed");

    // Test 2: Current device identified

    const currentDevices = devices.filter(
      (device) => device.isCurrentDevice,
    );

    assert.equal(currentDevices.length, 1);

    assert.equal(
      currentDevices[0]?.id,
      desktop.sessionId,
    );

    console.log("PASS 02: Current device identified");

    // Test 3: Other users' devices excluded

    assert.equal(
      devices.some(
        (device) => device.id === outsider.sessionId,
      ),
      false,
    );

    console.log("PASS 03: Device ownership enforced");

    // Test 4: Sensitive information excluded

    for (const device of devices) {
      assert.equal(
        Object.hasOwn(device, "refreshToken"),
        false,
      );

      assert.equal(
        Object.hasOwn(device, "tokenHash"),
        false,
      );

      assert.equal(
        Object.hasOwn(device, "accessToken"),
        false,
      );
    }

    console.log("PASS 04: Sensitive information excluded");

    // Test 5: Current session logout

    const logout = await logoutUser(
      userId,
      desktop.sessionId,
    );

    assert.equal(logout.success, true);

    assert.equal(
      await getActiveSession(
        desktop.sessionId,
        userId,
      ),
      null,
    );

    console.log("PASS 05: Current session revoked");

    // Test 6: Refresh tokens revoked

    assert.equal(
      await prisma.refreshToken.count({
        where: {
          sessionId: desktop.sessionId,
          revokedAt: null,
        },
      }),
      0,
    );

    await assert.rejects(
      () => rotateRefreshToken(
        desktop.refreshToken,
      ),
      /Invalid refresh token/,
    );

    console.log("PASS 06: Refresh tokens revoked");

    // Test 7: Repeated logout is idempotent

    const repeatedLogout = await logoutUser(
      userId,
      desktop.sessionId,
    );

    assert.equal(repeatedLogout.success, true);

    console.log("PASS 07: Logout is idempotent");

    // Test 8: Independent sessions preserved

    assert.ok(
      await getActiveSession(
        mobile.sessionId,
        userId,
      ),
    );

    assert.ok(
      await getActiveSession(
        tablet.sessionId,
        userId,
      ),
    );

    console.log("PASS 08: Independent sessions preserved");

    // Test 9: Remote device logout

    const remoteLogout = await logoutDevice(
      userId,
      mobile.sessionId,
    );

    assert.equal(remoteLogout.success, true);

    assert.equal(
      await getActiveSession(
        mobile.sessionId,
        userId,
      ),
      null,
    );

    const revokedMobile =
      await prisma.session.findUniqueOrThrow({
        where: {
          id: mobile.sessionId,
        },
      });

    assert.equal(
      revokedMobile.revocationReason,
      "REMOTE_LOGOUT",
    );

    console.log("PASS 09: Remote logout successful");

    // Test 10: Unauthorized remote logout rejected

    await assert.rejects(
      () => logoutDevice(
        userId,
        outsider.sessionId,
      ),
      SessionNotFoundError,
    );

    await assert.rejects(
      () => logoutDevice(
        userId,
        randomUUID(),
      ),
      SessionNotFoundError,
    );

    assert.ok(
      await getActiveSession(
        outsider.sessionId,
        outsiderId,
      ),
    );

    console.log("PASS 10: Unauthorized logout rejected");

    // Test 11: Logout from all devices

    await createSession({ userId });
    await createSession({ userId });

    const allLogout = await logoutAllDevices(
      userId,
    );

    assert.equal(allLogout.success, true);
    assert.equal(allLogout.revokedSessions, 3);

    const remainingDevices = await getUserDevices(
      userId,
      tablet.sessionId,
    );

    assert.equal(remainingDevices.length, 0);

    console.log("PASS 11: All user sessions revoked");

    // Test 12: Global logout isolation

    const remainingTokens =
      await prisma.refreshToken.count({
        where: {
          session: {
            userId,
          },
          revokedAt: null,
        },
      });

    assert.equal(remainingTokens, 0);

    assert.ok(
      await getActiveSession(
        outsider.sessionId,
        outsiderId,
      ),
    );

    const repeatedGlobalLogout =
      await logoutAllDevices(userId);

    assert.equal(
      repeatedGlobalLogout.revokedSessions,
      0,
    );

    console.log("PASS 12: Global logout isolation");

    console.log("----------------------------------------");
    console.log("ALL 12 LOGOUT SECURITY TESTS PASSED");
    console.log("----------------------------------------");

  } catch (error) {
    console.error("Logout security tests failed:", error);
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
