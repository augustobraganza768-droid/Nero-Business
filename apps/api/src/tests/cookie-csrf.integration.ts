
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";

import express from "express";
import cookieParser from "cookie-parser";

import {
  csrfProtection,
} from "../middleware/csrf.middleware.js";

import {
  REFRESH_COOKIE_NAME,
  setRefreshTokenCookie,
  getRefreshTokenCookie,
  clearRefreshTokenCookie,
} from "../modules/auth/cookie.service.js";

import { env } from "../config/env.js";

const app = express();

const refreshToken =
  randomBytes(64).toString("hex");

const expiresAt = new Date(
  Date.now() + 60 * 60 * 1000,
);

app.use(cookieParser());
app.use(csrfProtection);

// Create a secure cookie

app.post("/cookie", (_req, res) => {
  setRefreshTokenCookie(
    res,
    refreshToken,
    expiresAt,
  );

  res.status(200).json({
    success: true,
  });
});

// Read and validate a cookie

app.post("/validate", (req, res) => {
  const token = getRefreshTokenCookie(req);

  res.status(token ? 200 : 401).json({
    valid: token === refreshToken,
  });
});

// Clear a cookie

app.post("/clear", (_req, res) => {
  clearRefreshTokenCookie(res);

  res.status(204).end();
});

// Safe HTTP method

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
  });
});

async function main(): Promise<void> {
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    const address = server.address() as AddressInfo;

    const baseUrl =
      `http://127.0.0.1:${address.port}`;

    const trustedHeaders = {
      Origin: "http://localhost:5173",
      "X-Nero-CSRF": "1",
    };

    async function request(
      path: string,
      method = "POST",
      headers: Record<string, string> = {},
    ) {
      const response = await fetch(
        `${baseUrl}${path}`,
        {
          method,
          headers,
          signal: AbortSignal.timeout(5000),
        },
      );

      const body =
        response.status === 204
          ? null
          : await response.json();

      return {
        status: response.status,
        headers: response.headers,
        body,
      };
    }

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Cookie & CSRF Tests");
    console.log("----------------------------------------");

    // Test 1: Missing origin rejected

    const missingOrigin = await request("/cookie");

    assert.equal(missingOrigin.status, 403);

    assert.equal(
      missingOrigin.body.error.code,
      "CSRF_ORIGIN_REJECTED",
    );

    console.log("PASS 01: Missing origin rejected");

    // Test 2: Untrusted origin rejected

    const untrustedOrigin = await request(
      "/cookie",
      "POST",
      {
        Origin: "https://untrusted.example",
        "X-Nero-CSRF": "1",
      },
    );

    assert.equal(untrustedOrigin.status, 403);

    console.log("PASS 02: Untrusted origin rejected");

    // Test 3: Null origin rejected

    const nullOrigin = await request(
      "/cookie",
      "POST",
      {
        Origin: "null",
        "X-Nero-CSRF": "1",
      },
    );

    assert.equal(nullOrigin.status, 403);

    console.log("PASS 03: Null origin rejected");

    // Test 4: Missing CSRF header rejected

    const missingHeader = await request(
      "/cookie",
      "POST",
      {
        Origin: "http://localhost:5173",
      },
    );

    assert.equal(missingHeader.status, 403);

    assert.equal(
      missingHeader.body.error.code,
      "CSRF_HEADER_REQUIRED",
    );

    console.log("PASS 04: Missing CSRF header rejected");

    // Test 5: Invalid CSRF header rejected

    const invalidHeader = await request(
      "/cookie",
      "POST",
      {
        Origin: "http://localhost:5173",
        "X-Nero-CSRF": "invalid",
      },
    );

    assert.equal(invalidHeader.status, 403);

    console.log("PASS 05: Invalid CSRF header rejected");

    // Test 6: Cross-site request rejected

    const crossSite = await request(
      "/cookie",
      "POST",
      {
        ...trustedHeaders,
        "Sec-Fetch-Site": "cross-site",
      },
    );

    assert.equal(crossSite.status, 403);

    assert.equal(
      crossSite.body.error.code,
      "CSRF_CROSS_SITE_REJECTED",
    );

    console.log("PASS 06: Cross-site request rejected");

    // Test 7: Trusted request accepted

    const accepted = await request(
      "/cookie",
      "POST",
      trustedHeaders,
    );

    assert.equal(accepted.status, 200);

    console.log("PASS 07: Trusted request accepted");

    const cookie = accepted.headers.get("set-cookie");

    assert.ok(cookie);

    // Test 8: Correct cookie name

    assert.ok(
      cookie.startsWith(
        `${REFRESH_COOKIE_NAME}=`,
      ),
    );

    console.log("PASS 08: Correct cookie name");

    // Test 9: HttpOnly protection

    assert.match(cookie, /;\s*HttpOnly/i);

    console.log("PASS 09: HttpOnly protection");

    // Test 10: SameSite protection

    assert.match(cookie, /;\s*SameSite=Strict/i);

    console.log("PASS 10: SameSite protection");

    // Test 11: Restricted cookie path

    assert.match(
      cookie,
      /;\s*Path=\/api\/v1\/auth(?:;|$)/i,
    );

    console.log("PASS 11: Restricted cookie path");

    // Test 12: Environment-specific Secure flag

    assert.equal(
      /;\s*Secure(?:;|$)/i.test(cookie),
      env.NODE_ENV === "production",
    );

    console.log("PASS 12: Secure flag configuration");

    // Test 13: Cookie expiration

    const expiration =
      /;\s*Expires=([^;]+)/i.exec(cookie)?.[1];

    assert.ok(expiration);

    assert.equal(
      new Date(expiration).getTime(),
      Math.floor(expiresAt.getTime() / 1000) * 1000,
    );

    console.log("PASS 13: Cookie expiration configured");

    // Test 14: Host-only cookie

    assert.doesNotMatch(
      cookie,
      /;\s*Domain=/i,
    );

    console.log("PASS 14: Host-only cookie");

    // Test 15: Refresh token excluded from JSON

    assert.equal(
      JSON.stringify(accepted.body).includes(refreshToken),
      false,
    );

    console.log("PASS 15: Refresh token excluded from JSON");

    // Test 16: Valid cookie accepted

    const validCookie = await request(
      "/validate",
      "POST",
      {
        ...trustedHeaders,
        Cookie: `${REFRESH_COOKIE_NAME}=${refreshToken}`,
      },
    );

    assert.equal(validCookie.status, 200);
    assert.equal(validCookie.body.valid, true);

    console.log("PASS 16: Valid cookie accepted");

    // Test 17: Missing cookie rejected

    const missingCookie = await request(
      "/validate",
      "POST",
      trustedHeaders,
    );

    assert.equal(missingCookie.status, 401);

    console.log("PASS 17: Missing cookie rejected");

    // Test 18: Malformed cookie rejected

    const malformedCookie = await request(
      "/validate",
      "POST",
      {
        ...trustedHeaders,
        Cookie: `${REFRESH_COOKIE_NAME}=invalid`,
      },
    );

    assert.equal(malformedCookie.status, 401);

    console.log("PASS 18: Malformed cookie rejected");

    // Test 19: Cookie removal

    const cleared = await request(
      "/clear",
      "POST",
      trustedHeaders,
    );

    assert.equal(cleared.status, 204);

    const clearedCookie =
      cleared.headers.get("set-cookie");

    assert.ok(clearedCookie);

    assert.ok(
      clearedCookie.startsWith(
        `${REFRESH_COOKIE_NAME}=;`,
      ),
    );

    assert.match(
      clearedCookie,
      /;\s*Path=\/api\/v1\/auth(?:;|$)/i,
    );

    const clearedExpiration =
      /;\s*Expires=([^;]+)/i.exec(clearedCookie)?.[1];

    assert.ok(clearedExpiration);

    assert.ok(
      new Date(clearedExpiration).getTime() < Date.now(),
    );

    console.log("PASS 19: Cookie removal");

    // Test 20: Safe HTTP methods allowed

    const health = await request(
      "/health",
      "GET",
    );

    assert.equal(health.status, 200);

    console.log("PASS 20: Safe HTTP methods allowed");

    // Test 21: Sensitive responses not cached

    for (const response of [
      accepted,
      cleared,
      missingOrigin,
      untrustedOrigin,
      crossSite,
    ]) {
      assert.equal(
        response.headers.get("cache-control"),
        "no-store",
      );
    }

    console.log("PASS 21: Secure cache configuration");

    console.log("----------------------------------------");
    console.log("ALL 21 COOKIE & CSRF TESTS PASSED");
    console.log("----------------------------------------");

  } catch (error) {
    console.error("Cookie & CSRF tests failed:", error);
    process.exitCode = 1;

  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });

      server.closeIdleConnections();
    });

    console.log("Temporary test server closed");
  }
}

void main().catch((error) => {
  console.error("Test execution failed:", error);
  process.exitCode = 1;
});
