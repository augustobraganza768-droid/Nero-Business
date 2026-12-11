
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { ZodError } from "zod";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  registerUser,
} from "../modules/auth/registration.service.js";

import {
  loginUser,
  InvalidCredentialsError,
} from "../modules/auth/login.service.js";

import {
  verifyAccessToken,
  hashRefreshToken,
} from "../modules/auth/token.service.js";

import {
  needsRehash,
} from "../modules/auth/password.service.js";

async function main(): Promise<void> {
  const testId = randomUUID();

  const email = `${testId}@example.com`;
  const externalEmail = `${testId}-external@example.com`;

  const password = "NeroBusinessLogin2026!";

  const credentials = {
    email,
    password,
  };

  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Login Security Tests");
    console.log("----------------------------------------");

    const user = await registerUser({
      email,
      password,
      firstName: "Login",
      lastName: "Test",
    });

    // Test 1: Successful login

    const login = await loginUser(credentials, {
      ipAddress: "127.0.0.1",
      userAgent: "Nero Business Integration Test",
    });

    assert.equal(login.user.id, user.id);
    assert.ok(login.tokens.accessToken);
    assert.ok(login.tokens.refreshToken);
    assert.ok(login.tokens.sessionId);

    console.log("PASS 01: Successful login");

    // Test 2: Email normalization

    const normalized = await loginUser({
      email: ` ${email.toUpperCase()} `,
      password,
    });

    assert.equal(normalized.user.id, user.id);

    console.log("PASS 02: Email normalization");

    // Test 3: Invalid password rejected

    await assert.rejects(
      () => loginUser({
        email,
        password: "IncorrectPassword2026!",
      }),
      InvalidCredentialsError,
    );

    console.log("PASS 03: Invalid password rejected");

    // Test 4: Unknown account rejected

    await assert.rejects(
      () => loginUser({
        email: `${randomUUID()}@example.com`,
        password,
      }),
      InvalidCredentialsError,
    );

    console.log("PASS 04: Unknown account rejected");

    // Test 5: Invalid input rejected

    await assert.rejects(
      () => loginUser({
        email: "invalid-email",
        password,
      }),
      ZodError,
    );

    await assert.rejects(
      () => loginUser({
        email,
        password: "",
      }),
      ZodError,
    );

    console.log("PASS 05: Invalid input rejected");

    // Test 6: Sensitive information excluded

    assert.equal(
      Object.hasOwn(login.user, "passwordHash"),
      false,
    );

    assert.equal(
      Object.hasOwn(login.user, "password"),
      false,
    );

    console.log("PASS 06: Sensitive information excluded");

    // Test 7: Access token verified

    const payload = await verifyAccessToken(
      login.tokens.accessToken,
    );

    assert.equal(payload.userId, user.id);

    assert.equal(
      payload.sessionId,
      login.tokens.sessionId,
    );

    console.log("PASS 07: Access token verified");

    // Test 8: Session and refresh token persisted

    const session =
      await prisma.session.findUniqueOrThrow({
        where: {
          id: login.tokens.sessionId,
        },
      });

    assert.equal(session.userId, user.id);
    assert.equal(session.revokedAt, null);
    assert.equal(session.ipAddress, "127.0.0.1");

    assert.equal(
      session.userAgent,
      "Nero Business Integration Test",
    );

    const refreshToken =
      await prisma.refreshToken.findUniqueOrThrow({
        where: {
          tokenHash: hashRefreshToken(
            login.tokens.refreshToken,
          ),
        },
      });

    assert.equal(refreshToken.sessionId, session.id);
    assert.equal(refreshToken.revokedAt, null);
    assert.equal(refreshToken.consumedAt, null);

    console.log("PASS 08: Session securely persisted");

    // Test 9: Independent login sessions

    assert.notEqual(
      login.tokens.sessionId,
      normalized.tokens.sessionId,
    );

    assert.notEqual(
      login.tokens.refreshToken,
      normalized.tokens.refreshToken,
    );

    console.log("PASS 09: Independent sessions created");

    // Test 10: Automatic password hash upgrade

    const oldHash = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: oldHash,
      },
    });

    assert.equal(needsRehash(oldHash), true);

    await loginUser(credentials);

    const upgraded =
      await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });

    assert.ok(upgraded.passwordHash);

    assert.notEqual(
      upgraded.passwordHash,
      oldHash,
    );

    assert.equal(
      needsRehash(upgraded.passwordHash),
      false,
    );

    assert.equal(
      await bcrypt.compare(
        password,
        upgraded.passwordHash,
      ),
      true,
    );

    console.log("PASS 10: Password hash upgraded");

    // Test 11: Inactive account rejected

    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: false },
    });

    const sessionCount =
      await prisma.session.count({
        where: { userId: user.id },
      });

    await assert.rejects(
      () => loginUser(credentials),
      InvalidCredentialsError,
    );

    assert.equal(
      await prisma.session.count({
        where: { userId: user.id },
      }),
      sessionCount,
    );

    console.log("PASS 11: Inactive account rejected");

    // Test 12: Account without password rejected

    const externalUser = await prisma.user.create({
      data: {
        email: externalEmail,
        firstName: "External",
        lastName: "Test",
        passwordHash: null,
        isActive: true,
      },
    });

    await assert.rejects(
      () => loginUser({
        email: externalEmail,
        password,
      }),
      InvalidCredentialsError,
    );

    assert.equal(
      await prisma.session.count({
        where: {
          userId: externalUser.id,
        },
      }),
      0,
    );

    console.log("PASS 12: Passwordless account protected");

    console.log("----------------------------------------");
    console.log("ALL 12 LOGIN SECURITY TESTS PASSED");
    console.log("----------------------------------------");

  } catch (error) {
    console.error("Login security tests failed:", error);
    process.exitCode = 1;

  } finally {
    try {
      await prisma.user.deleteMany({
        where: {
          email: {
            in: [email, externalEmail],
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
