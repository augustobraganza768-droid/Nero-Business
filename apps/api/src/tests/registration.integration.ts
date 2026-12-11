
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { ZodError } from "zod";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  registerUser,
  RegistrationConflictError,
} from "../modules/auth/registration.service.js";

import {
  verifyPassword,
} from "../modules/auth/password.service.js";

async function main(): Promise<void> {
  const testId = randomUUID();
  const email = `${testId}@example.com`;

  const input = {
    email,
    firstName: "Augusto",
    lastName: "Test",
    password: "NeroBusinessTest2026!",
  };

  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Registration Tests");
    console.log("----------------------------------------");

    // Test 1: Successful registration

    const user = await registerUser({
      ...input,
      email: ` ${email.toUpperCase()} `,
      firstName: " Augusto ",
      lastName: " Test ",
    });

    assert.ok(user.id);
    assert.equal(user.isActive, true);

    console.log("PASS 01: User registered successfully");

    // Test 2: Email normalization

    assert.equal(user.email, email);

    console.log("PASS 02: Email normalized");

    // Test 3: Name normalization

    assert.equal(user.firstName, "Augusto");
    assert.equal(user.lastName, "Test");

    console.log("PASS 03: Names normalized");

    // Test 4: Password hash protected

    assert.equal(
      Object.hasOwn(user, "passwordHash"),
      false,
    );

    assert.equal(
      Object.hasOwn(user, "password"),
      false,
    );

    console.log("PASS 04: Sensitive fields excluded");

    // Test 5: Password stored securely

    const storedUser =
      await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });

    assert.ok(storedUser.passwordHash);

    assert.notEqual(
      storedUser.passwordHash,
      input.password,
    );

    assert.equal(
      await verifyPassword(
        input.password,
        storedUser.passwordHash,
      ),
      true,
    );

    console.log("PASS 05: Password securely hashed");

    // Test 6: Duplicate email rejected

    await assert.rejects(
      () => registerUser(input),
      RegistrationConflictError,
    );

    console.log("PASS 06: Duplicate email rejected");

    // Test 7: Case-insensitive duplicate rejected

    await assert.rejects(
      () => registerUser({
        ...input,
        email: email.toUpperCase(),
      }),
      RegistrationConflictError,
    );

    console.log("PASS 07: Normalized duplicate rejected");

    // Test 8: Invalid email rejected

    await assert.rejects(
      () => registerUser({
        ...input,
        email: "invalid-email",
      }),
      ZodError,
    );

    console.log("PASS 08: Invalid email rejected");

    // Test 9: Weak password rejected

    await assert.rejects(
      () => registerUser({
        ...input,
        password: "123456",
      }),
      ZodError,
    );

    console.log("PASS 09: Short password rejected");

    // Test 10: Oversized password rejected

    await assert.rejects(
      () => registerUser({
        ...input,
        password: "a".repeat(73),
      }),
      ZodError,
    );

    console.log("PASS 10: Oversized password rejected");

    // Test 11: Empty name rejected

    await assert.rejects(
      () => registerUser({
        ...input,
        firstName: "   ",
      }),
      ZodError,
    );

    console.log("PASS 11: Empty name rejected");

    // Test 12: Privilege injection rejected

    await assert.rejects(
      () => registerUser({
        ...input,
        role: "Owner",
        isAdmin: true,
        isActive: true,
      }),
      ZodError,
    );

    const memberships =
      await prisma.membership.count({
        where: { userId: user.id },
      });

    assert.equal(memberships, 0);

    console.log("PASS 12: Privilege injection rejected");

    console.log("----------------------------------------");
    console.log("ALL 12 REGISTRATION TESTS PASSED");
    console.log("----------------------------------------");

  } catch (error) {
    console.error("Registration tests failed:", error);
    process.exitCode = 1;

  } finally {
    try {
      await prisma.user.deleteMany({
        where: { email },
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
