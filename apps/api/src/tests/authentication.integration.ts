
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import express from "express";
import { SignJWT } from "jose";

import { env } from "../config/env.js";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  authenticate,
} from "../middleware/authentication.middleware.js";

import {
  createSession,
  revokeSession,
} from "../modules/auth/session.service.js";

import {
  generateAccessToken,
} from "../modules/auth/token.service.js";

async function main(): Promise<void> {
  const userId = randomUUID();
  const outsiderId = randomUUID();

  let server: Server | undefined;

  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Authentication Tests");
    console.log("----------------------------------------");

    await prisma.user.createMany({
      data: [
        {
          id: userId,
          email: `${userId}@example.com`,
          firstName: "Authentication",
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

    const app = express();

    // Temporary protected endpoint

    app.get("/protected", authenticate, (_req, res) => {
      res.status(200).json({
        userId: res.locals.userId,
        sessionId: res.locals.sessionId,
        tokenId: res.locals.tokenId,
      });
    });

    const testServer = app.listen(0, "127.0.0.1");

    server = testServer;

    await new Promise<void>((resolve, reject) => {
      testServer.once("listening", resolve);
      testServer.once("error", reject);
    });

    const address = testServer.address() as AddressInfo;

    const url =
      `http://127.0.0.1:${address.port}/protected`;

    async function request(
      authorization?: string,
    ): Promise<Response> {
      return fetch(url, {
        headers: authorization
          ? { Authorization: authorization }
          : {},
        signal: AbortSignal.timeout(5000),
      });
    }

    async function expectStatus(
      expected: number,
      authorization?: string,
    ): Promise<void> {
      const response = await request(authorization);

      await response.text();

      assert.equal(response.status, expected);
    }

    const session = await createSession({ userId });

    // Test 1: Missing authorization

    await expectStatus(401);

    console.log("PASS 01: Missing token rejected");

    // Test 2: Invalid authorization scheme

    await expectStatus(401, "Basic invalid");

    console.log("PASS 02: Invalid scheme rejected");

    // Test 3: Malformed JWT

    await expectStatus(401, "Bearer invalid-token");

    console.log("PASS 03: Malformed JWT rejected");

    // Test 4: Valid authentication

    const response = await request(
      `Bearer ${session.accessToken}`,
    );

    assert.equal(response.status, 200);

    const body = await response.json() as {
      userId: string;
      sessionId: string;
      tokenId: string;
    };

    assert.equal(body.userId, userId);
    assert.equal(body.sessionId, session.sessionId);
    assert.ok(body.tokenId);

    console.log("PASS 04: Valid authentication accepted");

    // Test 5: Sensitive response caching disabled

    assert.equal(
      response.headers.get("cache-control"),
      "no-store",
    );

    console.log("PASS 05: Response caching disabled");

    // Test 6: Tampered JWT

    const parts = session.accessToken.split(".");
    const signature = parts[2]!;

    const modifiedSignature =
      (signature[0] === "A" ? "B" : "A") +
      signature.slice(1);

    const tampered =
      `${parts[0]}.${parts[1]}.${modifiedSignature}`;

    await expectStatus(401, `Bearer ${tampered}`);

    console.log("PASS 06: Tampered JWT rejected");

    // Test 7: Expired JWT

    const expiredToken = await new SignJWT({
      sid: session.sessionId,
      tokenType: "access",
    })
      .setProtectedHeader({
        alg: "HS256",
        typ: "JWT",
      })
      .setSubject(userId)
      .setIssuer(env.JWT_ISSUER)
      .setAudience(env.JWT_AUDIENCE)
      .setIssuedAt()
      .setJti(randomUUID())
      .setExpirationTime(
        Math.floor(Date.now() / 1000) - 60,
      )
      .sign(
        Buffer.from(env.JWT_ACCESS_SECRET, "hex"),
      );

    await expectStatus(
      401,
      `Bearer ${expiredToken}`,
    );

    console.log("PASS 07: Expired JWT rejected");

    // Test 8: Nonexistent session

    const unknownSessionToken =
      await generateAccessToken(
        userId,
        randomUUID(),
      );

    await expectStatus(
      401,
      `Bearer ${unknownSessionToken}`,
    );

    console.log("PASS 08: Unknown session rejected");

    // Test 9: Session ownership mismatch

    const mismatchedToken =
      await generateAccessToken(
        outsiderId,
        session.sessionId,
      );

    await expectStatus(
      401,
      `Bearer ${mismatchedToken}`,
    );

    console.log("PASS 09: Session ownership enforced");

    // Test 10: Revoked session

    await revokeSession(
      session.sessionId,
      userId,
    );

    await expectStatus(
      401,
      `Bearer ${session.accessToken}`,
    );

    console.log("PASS 10: Revoked session rejected");

    // Test 11: Expired session

    const expiredSession =
      await createSession({ userId });

    await prisma.session.update({
      where: {
        id: expiredSession.sessionId,
      },
      data: {
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    await expectStatus(
      401,
      `Bearer ${expiredSession.accessToken}`,
    );

    console.log("PASS 11: Expired session rejected");

    // Test 12: Inactive user

    const inactiveSession =
      await createSession({ userId });

    await prisma.user.update({
      where: { id: userId },
      data: { isActive: false },
    });

    await expectStatus(
      401,
      `Bearer ${inactiveSession.accessToken}`,
    );

    console.log("PASS 12: Inactive user rejected");

    console.log("----------------------------------------");
    console.log("ALL 12 AUTHENTICATION TESTS PASSED");
    console.log("----------------------------------------");

  } catch (error) {
    console.error("Authentication tests failed:", error);
    process.exitCode = 1;

  } finally {
    try {
      const activeServer = server;

      if (activeServer?.listening) {
        await new Promise<void>((resolve, reject) => {
          activeServer.close((error) => {
            if (error) reject(error);
            else resolve();
          });

          activeServer.closeAllConnections();
        });
      }
    } catch (error) {
      console.error("Server cleanup failed:", error);
      process.exitCode = 1;
    }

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
      console.error("Database cleanup failed:", error);
      process.exitCode = 1;

    } finally {
      await disconnectDatabase();
    }
  }
}

void main();
