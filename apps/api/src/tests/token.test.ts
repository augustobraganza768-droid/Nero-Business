
import assert from "node:assert/strict";

import {
  randomUUID,
  randomBytes,
} from "node:crypto";

import { SignJWT } from "jose";

import { env } from "../config/env.js";

import {
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  getRefreshTokenExpiration,
} from "../modules/auth/token.service.js";

async function main(): Promise<void> {
  try {
    console.log("----------------------------------------");
    console.log("NERO BUSINESS - JWT Security Tests");
    console.log("----------------------------------------");

    const userId = randomUUID();
    const sessionId = randomUUID();

    const secret = Buffer.from(
      env.JWT_ACCESS_SECRET,
      "hex",
    );

    // Test 1: Access token generation

    const token = await generateAccessToken(
      userId,
      sessionId,
    );

    assert.equal(token.split(".").length, 3);

    console.log("PASS 01: Access token generated");

    // Test 2: Valid token verification

    const payload = await verifyAccessToken(token);

    assert.equal(payload.userId, userId);
    assert.equal(payload.sessionId, sessionId);
    assert.ok(payload.tokenId);

    console.log("PASS 02: Valid token verified");

    // Test 3: Unique token identifiers

    const secondToken = await generateAccessToken(
      userId,
      sessionId,
    );

    const secondPayload =
      await verifyAccessToken(secondToken);

    assert.notEqual(
      payload.tokenId,
      secondPayload.tokenId,
    );

    console.log("PASS 03: Unique token identifiers");

    // Test 4: Tampered token

    const parts = token.split(".");
    const signature = parts[2]!;

    const modifiedSignature =
      (signature[0] === "A" ? "B" : "A") +
      signature.slice(1);

    const tamperedToken =
      `${parts[0]}.${parts[1]}.${modifiedSignature}`;

    await assert.rejects(() =>
      verifyAccessToken(tamperedToken),
    );

    console.log("PASS 04: Tampered token rejected");

    // Test 5: Invalid signature

    const invalidToken = await new SignJWT({
      sid: sessionId,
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
      .setExpirationTime("15m")
      .sign(randomBytes(64));

    await assert.rejects(() =>
      verifyAccessToken(invalidToken),
    );

    console.log("PASS 05: Invalid signature rejected");

    // Test 6: Expired token

    const expiredToken = await new SignJWT({
      sid: sessionId,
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
      .sign(secret);

    await assert.rejects(() =>
      verifyAccessToken(expiredToken),
    );

    console.log("PASS 06: Expired token rejected");

    // Test 7: Invalid issuer

    const invalidIssuerToken = await new SignJWT({
      sid: sessionId,
      tokenType: "access",
    })
      .setProtectedHeader({
        alg: "HS256",
        typ: "JWT",
      })
      .setSubject(userId)
      .setIssuer("untrusted-issuer")
      .setAudience(env.JWT_AUDIENCE)
      .setIssuedAt()
      .setJti(randomUUID())
      .setExpirationTime("15m")
      .sign(secret);

    await assert.rejects(() =>
      verifyAccessToken(invalidIssuerToken),
    );

    console.log("PASS 07: Invalid issuer rejected");

    // Test 8: Invalid audience

    const invalidAudienceToken = await new SignJWT({
      sid: sessionId,
      tokenType: "access",
    })
      .setProtectedHeader({
        alg: "HS256",
        typ: "JWT",
      })
      .setSubject(userId)
      .setIssuer(env.JWT_ISSUER)
      .setAudience("untrusted-audience")
      .setIssuedAt()
      .setJti(randomUUID())
      .setExpirationTime("15m")
      .sign(secret);

    await assert.rejects(() =>
      verifyAccessToken(invalidAudienceToken),
    );

    console.log("PASS 08: Invalid audience rejected");

    // Test 9: Refresh token generation

    const refreshToken = generateRefreshToken();

    assert.match(refreshToken, /^[a-f0-9]{128}$/);

    console.log("PASS 09: Refresh token generated");

    // Test 10: Refresh token uniqueness

    const secondRefreshToken = generateRefreshToken();

    assert.notEqual(
      refreshToken,
      secondRefreshToken,
    );

    console.log("PASS 10: Unique refresh tokens");

    // Test 11: Refresh token hashing

    const refreshHash = hashRefreshToken(refreshToken);

    assert.match(refreshHash, /^[a-f0-9]{64}$/);

    assert.notEqual(refreshHash, refreshToken);

    assert.equal(
      hashRefreshToken(refreshToken),
      refreshHash,
    );

    assert.notEqual(
      hashRefreshToken(secondRefreshToken),
      refreshHash,
    );

    console.log("PASS 11: Refresh token hashing verified");

    // Test 12: Refresh token expiration

    const before = Date.now();

    const expiration = getRefreshTokenExpiration();

    const after = Date.now();

    const duration =
      env.REFRESH_TOKEN_EXPIRES_DAYS *
      24 * 60 * 60 * 1000;

    assert.ok(
      expiration.getTime() >= before + duration,
    );

    assert.ok(
      expiration.getTime() <= after + duration,
    );

    console.log("PASS 12: Refresh expiration verified");

    console.log("----------------------------------------");
    console.log("ALL 12 JWT SECURITY TESTS PASSED");
    console.log("----------------------------------------");
  } catch (error) {
    console.error("JWT security tests failed:", error);
    process.exitCode = 1;
  }
}

void main();
