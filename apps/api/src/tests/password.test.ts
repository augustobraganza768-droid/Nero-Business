
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";

import {
  validatePassword,
  hashPassword,
  verifyPassword,
  needsRehash,
} from "../modules/auth/password.service.js";

async function main(): Promise<void> {
  try {
    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Password Security Tests");
    console.log("----------------------------------------");

    const password = "NeroTestPassword2026!";

    // Test 1: Valid password

    assert.doesNotThrow(() => {
      validatePassword(password);
    });

    console.log("PASS 01: Valid password accepted");

    // Test 2: Short password

    assert.throws(() => {
      validatePassword("short");
    });

    console.log("PASS 02: Short password rejected");

    // Test 3: Maximum password length

    assert.throws(() => {
      validatePassword("a".repeat(73));
    });

    console.log("PASS 03: Oversized password rejected");

    // Test 4: Unicode byte limit

    assert.throws(() => {
      validatePassword("😀".repeat(19));
    });

    console.log("PASS 04: Unicode byte limit enforced");

    // Test 5: Password hashing

    const hash = await hashPassword(password);

    assert.notEqual(hash, password);
    assert.equal(hash.length, 60);

    console.log("PASS 05: Password hashed successfully");

    // Test 6: Correct password

    assert.equal(
      await verifyPassword(password, hash),
      true,
    );

    console.log("PASS 06: Correct password accepted");

    // Test 7: Incorrect password

    assert.equal(
      await verifyPassword("IncorrectPassword2026!", hash),
      false,
    );

    console.log("PASS 07: Incorrect password rejected");

    // Test 8: Random salt

    const secondHash = await hashPassword(password);

    assert.notEqual(hash, secondHash);

    assert.equal(
      await verifyPassword(password, secondHash),
      true,
    );

    console.log("PASS 08: Unique salts verified");

    // Test 9: Current hash configuration

    assert.equal(needsRehash(hash), false);

    console.log("PASS 09: Current hash is valid");

    // Test 10: Outdated work factor

    const oldHash = await bcrypt.hash(password, 10);

    assert.equal(needsRehash(oldHash), true);

    console.log("PASS 10: Outdated hash detected");

    console.log("----------------------------------------");
    console.log("ALL 10 PASSWORD SECURITY TESTS PASSED");
    console.log("----------------------------------------");
  } catch (error) {
    console.error("Password security tests failed:", error);
    process.exitCode = 1;
  }
}

void main();
