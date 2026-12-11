
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";

import {
  apiRateLimiter,
  registerRateLimiter,
  loginRateLimiter,
  refreshRateLimiter,
} from "../middleware/rate-limit.middleware.js";

const app = express();

// Registration test endpoint

app.post(
  "/register",
  registerRateLimiter,
  (_req, res) => {
    res.status(201).json({ success: true });
  },
);

// Login test endpoint

app.post(
  "/login",
  loginRateLimiter,
  (req, res) => {
    if (req.get("x-test-login") === "success") {
      res.status(200).json({ success: true });
      return;
    }

    res.status(401).json({ success: false });
  },
);

// Refresh token test endpoint

app.post(
  "/refresh",
  refreshRateLimiter,
  (_req, res) => {
    res.status(200).json({ success: true });
  },
);

// General API test endpoint

app.get(
  "/general",
  apiRateLimiter,
  (_req, res) => {
    res.status(200).json({ success: true });
  },
);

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

      const body = await response.json();

      return {
        status: response.status,
        headers: response.headers,
        body,
      };
    }

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Rate Limiting Tests");
    console.log("----------------------------------------");

    // Test 1: Registration requests allowed

    for (let i = 0; i < 5; i++) {
      const response = await request("/register");

      assert.equal(response.status, 201);
    }

    console.log("PASS 01: Registration requests allowed");

    // Test 2: Registration limit enforced

    const registrationBlocked =
      await request("/register");

    assert.equal(
      registrationBlocked.status,
      429,
    );

    assert.equal(
      registrationBlocked.body.error.code,
      "REGISTRATION_RATE_LIMIT",
    );

    console.log("PASS 02: Registration limit enforced");

    // Test 3: Successful logins excluded

    for (let i = 0; i < 12; i++) {
      const response = await request(
        "/login",
        "POST",
        {
          "x-test-login": "success",
        },
      );

      assert.equal(response.status, 200);
    }

    console.log("PASS 03: Successful logins excluded");

    // Test 4: Failed login attempts allowed

    for (let i = 0; i < 10; i++) {
      const response = await request("/login");

      assert.equal(response.status, 401);
    }

    console.log("PASS 04: Failed login attempts counted");

    // Test 5: Brute force protection

    const loginBlocked =
      await request("/login");

    assert.equal(loginBlocked.status, 429);

    assert.equal(
      loginBlocked.body.error.code,
      "LOGIN_RATE_LIMIT",
    );

    console.log("PASS 05: Brute force protection enforced");

    // Test 6: Refresh requests allowed

    for (let i = 0; i < 30; i++) {
      const response = await request("/refresh");

      assert.equal(response.status, 200);
    }

    console.log("PASS 06: Refresh requests allowed");

    // Test 7: Refresh limit enforced

    const refreshBlocked =
      await request("/refresh");

    assert.equal(refreshBlocked.status, 429);

    assert.equal(
      refreshBlocked.body.error.code,
      "REFRESH_RATE_LIMIT",
    );

    console.log("PASS 07: Refresh limit enforced");

    // Test 8: General API requests allowed

    for (let i = 0; i < 300; i++) {
      const response = await request(
        "/general",
        "GET",
      );

      assert.equal(response.status, 200);
    }

    console.log("PASS 08: General API requests allowed");

    // Test 9: General API limit enforced

    const apiBlocked = await request(
      "/general",
      "GET",
    );

    assert.equal(apiBlocked.status, 429);

    assert.equal(
      apiBlocked.body.error.code,
      "RATE_LIMIT_EXCEEDED",
    );

    console.log("PASS 09: General API limit enforced");

    // Test 10: Standard rate limit headers

    assert.ok(
      apiBlocked.headers.get("ratelimit"),
    );

    assert.ok(
      apiBlocked.headers.get("ratelimit-policy"),
    );

    console.log("PASS 10: Standard headers available");

    // Test 11: Retry-After header

    const retryAfter =
      loginBlocked.headers.get("retry-after");

    assert.ok(retryAfter);

    assert.ok(Number(retryAfter) > 0);

    console.log("PASS 11: Retry-After header available");

    // Test 12: Secure error responses

    for (const response of [
      registrationBlocked,
      loginBlocked,
      refreshBlocked,
      apiBlocked,
    ]) {
      assert.equal(
        response.headers.get("cache-control"),
        "no-store",
      );

      assert.equal(
        response.body.success,
        false,
      );

      assert.equal(
        typeof response.body.timestamp,
        "string",
      );

      assert.equal(
        Object.hasOwn(response.body, "stack"),
        false,
      );
    }

    console.log("PASS 12: Secure error responses");

    console.log("----------------------------------------");
    console.log("ALL 12 RATE LIMITING TESTS PASSED");
    console.log("----------------------------------------");

  } catch (error) {
    console.error("Rate limiting tests failed:", error);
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
