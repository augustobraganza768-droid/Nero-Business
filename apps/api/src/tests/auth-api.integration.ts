
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";

import { app } from "../app.js";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  REFRESH_COOKIE_NAME,
} from "../modules/auth/cookie.service.js";

async function main(): Promise<void> {
  const email = `${randomUUID()}@example.com`;
  const password = "NeroBusinessTest2026!";

  const server = app.listen(0, "127.0.0.1");

  let passedTests = 0;

  function pass(message: string): void {
    passedTests++;

    console.log(
      `PASS ${String(passedTests).padStart(2, "0")}: ${message}`,
    );
  }

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    await connectDatabase();

    const address = server.address() as AddressInfo;

    const baseUrl =
      `http://127.0.0.1:${address.port}/api/v1/auth`;

    interface RequestOptions {
      method?: string;
      body?: unknown;
      token?: string;
      cookie?: string;
      csrf?: boolean;
      origin?: string;
    }

    async function request(
      path: string,
      options: RequestOptions = {},
    ) {
      const headers: Record<string, string> = {};

      if (options.csrf !== false) {
        headers.Origin =
          options.origin ?? "http://localhost:5173";

        headers["X-Nero-CSRF"] = "1";
      }

      if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      if (options.token) {
        headers.Authorization =
          `Bearer ${options.token}`;
      }

      if (options.cookie) {
        headers.Cookie = options.cookie;
      }

      const response = await fetch(
        `${baseUrl}${path}`,
        {
          method: options.method ?? "GET",
          headers,
          body:
            options.body !== undefined
              ? JSON.stringify(options.body)
              : undefined,
          signal: AbortSignal.timeout(10000),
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

    function extractCookie(headers: Headers): string {
      const rawCookie = headers
        .getSetCookie()
        .find((cookie) =>
          cookie.startsWith(`${REFRESH_COOKIE_NAME}=`),
        );

      assert.ok(rawCookie);

      const cookie = rawCookie.split(";")[0];

      assert.ok(cookie);

      return cookie;
    }

    function assertClearedCookie(headers: Headers): void {
      const rawCookie = headers
        .getSetCookie()
        .find((cookie) =>
          cookie.startsWith(`${REFRESH_COOKIE_NAME}=`),
        );

      assert.ok(rawCookie);

      assert.ok(
        rawCookie.startsWith(
          `${REFRESH_COOKIE_NAME}=;`,
        ),
      );

      const expiration =
        /;\s*Expires=([^;]+)/i.exec(rawCookie)?.[1];

      assert.ok(expiration);

      assert.ok(
        new Date(expiration).getTime() < Date.now(),
      );
    }

    async function login() {
      const response = await request("/login", {
        method: "POST",
        body: { email, password },
      });

      assert.equal(response.status, 200);

      return {
        response,
        tokens: response.body.data.tokens,
        cookie: extractCookie(response.headers),
      };
    }

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Authentication Regression");
    console.log("----------------------------------------");

    const registrationData = {
      email,
      password,
      firstName: "Nero",
      lastName: "Regression",
    };

    // Test 1: Registration

    const registration = await request("/register", {
      method: "POST",
      body: registrationData,
    });

    assert.equal(registration.status, 201);
    assert.equal(registration.body.success, true);

    const userId = registration.body.data.user.id;

    assert.ok(userId);

    pass("User registration");

    // Test 2: Sensitive user data

    assert.equal(
      Object.hasOwn(
        registration.body.data.user,
        "passwordHash",
      ),
      false,
    );

    assert.equal(
      Object.hasOwn(
        registration.body.data.user,
        "password",
      ),
      false,
    );

    pass("Sensitive user information protected");

    // Test 3: Duplicate registration

    const duplicate = await request("/register", {
      method: "POST",
      body: registrationData,
    });

    assert.equal(duplicate.status, 409);

    pass("Duplicate registration rejected");

    // Test 4: Invalid registration

    const invalidRegistration =
      await request("/register", {
        method: "POST",
        body: {
          ...registrationData,
          email: "invalid-email",
        },
      });

    assert.equal(invalidRegistration.status, 400);

    pass("Invalid registration rejected");

    // Test 5: Invalid credentials

    const invalidLogin = await request("/login", {
      method: "POST",
      body: {
        email,
        password: "IncorrectPassword",
      },
    });

    assert.equal(invalidLogin.status, 401);

    pass("Invalid credentials rejected");

    // Test 6: Successful login

    const firstLogin = await login();

    assert.ok(firstLogin.tokens.accessToken);
    assert.ok(firstLogin.tokens.sessionId);

    pass("Successful login");

    // Test 7: Refresh token excluded from JSON

    assert.equal(
      Object.hasOwn(
        firstLogin.tokens,
        "refreshToken",
      ),
      false,
    );

    const refreshSecret =
      firstLogin.cookie.slice(
        REFRESH_COOKIE_NAME.length + 1,
      );

    assert.match(refreshSecret, /^[a-f0-9]{128}$/);

    assert.equal(
      JSON.stringify(firstLogin.response.body)
        .includes(refreshSecret),
      false,
    );

    pass("Refresh token excluded from JSON");

    // Test 8: Secure cookie issued

    const loginCookie =
      firstLogin.response.headers.getSetCookie()
        .find((cookie) =>
          cookie.startsWith(`${REFRESH_COOKIE_NAME}=`),
        );

    assert.ok(loginCookie);

    assert.match(loginCookie, /;\s*HttpOnly/i);
    assert.match(loginCookie, /;\s*SameSite=Strict/i);

    assert.match(
      loginCookie,
      /;\s*Path=\/api\/v1\/auth(?:;|$)/i,
    );

    pass("Secure refresh cookie issued");

    // Test 9: Unauthenticated profile rejected

    const unauthorized = await request("/me");

    assert.equal(unauthorized.status, 401);

    pass("Unauthenticated access rejected");

    // Test 10: Authenticated profile

    const profile = await request("/me", {
      token: firstLogin.tokens.accessToken,
    });

    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.user.id, userId);
    assert.equal(profile.body.data.user.email, email);

    pass("Authenticated profile retrieved");

    // Test 11: Active sessions

    const sessions = await request("/sessions", {
      token: firstLogin.tokens.accessToken,
    });

    assert.equal(sessions.status, 200);

    assert.equal(
      sessions.body.data.sessions.length,
      1,
    );

    assert.equal(
      sessions.body.data.sessions[0].isCurrentDevice,
      true,
    );

    pass("Active sessions retrieved");

    // Test 12: Missing CSRF protection

    const missingCsrf = await request("/refresh", {
      method: "POST",
      cookie: firstLogin.cookie,
      csrf: false,
    });

    assert.equal(missingCsrf.status, 403);

    pass("Missing CSRF headers rejected");

    // Test 13: Untrusted origin

    const untrustedOrigin = await request("/refresh", {
      method: "POST",
      cookie: firstLogin.cookie,
      origin: "https://untrusted.example",
    });

    assert.equal(untrustedOrigin.status, 403);

    assert.equal(
      untrustedOrigin.headers.get(
        "access-control-allow-origin",
      ),
      null,
    );

    pass("Untrusted origin rejected");

    // Test 14: Missing refresh cookie

    const missingCookie = await request("/refresh", {
      method: "POST",
    });

    assert.equal(missingCookie.status, 401);

    pass("Missing refresh cookie rejected");

    // Test 15: JSON refresh token rejected

    const jsonRefresh = await request("/refresh", {
      method: "POST",
      body: {
        refreshToken: refreshSecret,
      },
    });

    assert.equal(jsonRefresh.status, 401);

    pass("JSON refresh token rejected");

    // Test 16: Cookie-based token rotation

    const refresh = await request("/refresh", {
      method: "POST",
      cookie: firstLogin.cookie,
    });

    assert.equal(refresh.status, 200);

    const rotatedTokens = refresh.body.data.tokens;
    const rotatedCookie = extractCookie(refresh.headers);

    assert.notEqual(rotatedCookie, firstLogin.cookie);

    assert.notEqual(
      rotatedTokens.accessToken,
      firstLogin.tokens.accessToken,
    );

    assert.equal(
      rotatedTokens.sessionId,
      firstLogin.tokens.sessionId,
    );

    pass("Cookie-based refresh token rotation");

    // Test 17: Rotated token not exposed

    assert.equal(
      Object.hasOwn(rotatedTokens, "refreshToken"),
      false,
    );

    const rotatedSecret = rotatedCookie.slice(
      REFRESH_COOKIE_NAME.length + 1,
    );

    assert.equal(
      JSON.stringify(refresh.body)
        .includes(rotatedSecret),
      false,
    );

    pass("Rotated refresh token not exposed");

    // Test 18: Session expiration preserved

    assert.equal(
      rotatedTokens.expiresAt,
      firstLogin.tokens.expiresAt,
    );

    pass("Original session expiration preserved");

    // Test 19: Refresh token reuse

    const reuse = await request("/refresh", {
      method: "POST",
      cookie: firstLogin.cookie,
    });

    assert.equal(reuse.status, 401);

    assertClearedCookie(reuse.headers);

    pass("Refresh token reuse rejected");

    // Test 20: Compromised session revoked

    const compromised = await request("/me", {
      token: rotatedTokens.accessToken,
    });

    assert.equal(compromised.status, 401);

    pass("Compromised session revoked");

    // Create another session

    const secondLogin = await login();

    // Test 21: Current session logout

    const logout = await request("/logout", {
      method: "POST",
      token: secondLogin.tokens.accessToken,
      cookie: secondLogin.cookie,
    });

    assert.equal(logout.status, 204);

    pass("Current session logout");

    // Test 22: Cookie cleared after logout

    assertClearedCookie(logout.headers);

    pass("Refresh cookie cleared after logout");

    // Test 23: Revoked access token rejected

    const revokedAccess = await request("/me", {
      token: secondLogin.tokens.accessToken,
    });

    assert.equal(revokedAccess.status, 401);

    pass("Logged-out access token rejected");

    // Test 24: Revoked refresh cookie rejected

    const revokedRefresh = await request("/refresh", {
      method: "POST",
      cookie: secondLogin.cookie,
    });

    assert.equal(revokedRefresh.status, 401);

    pass("Logged-out refresh cookie rejected");

    // Create two independent sessions

    const deviceOne = await login();
    const deviceTwo = await login();

    // Test 25: Multiple sessions

    const multipleSessions = await request("/sessions", {
      token: deviceOne.tokens.accessToken,
    });

    assert.equal(multipleSessions.status, 200);

    assert.equal(
      multipleSessions.body.data.sessions.length,
      2,
    );

    pass("Multiple sessions supported");

    // Test 26: Remote session revocation

    const remoteLogout = await request(
      `/sessions/${deviceTwo.tokens.sessionId}`,
      {
        method: "DELETE",
        token: deviceOne.tokens.accessToken,
        cookie: deviceOne.cookie,
      },
    );

    assert.equal(remoteLogout.status, 204);

    const revokedDevice = await request("/me", {
      token: deviceTwo.tokens.accessToken,
    });

    assert.equal(revokedDevice.status, 401);

    pass("Remote session revocation");

    // Test 27: Global logout

    const globalLogout = await request("/logout-all", {
      method: "POST",
      token: deviceOne.tokens.accessToken,
      cookie: deviceOne.cookie,
    });

    assert.equal(globalLogout.status, 200);

    assert.equal(
      globalLogout.body.data.revokedSessions,
      1,
    );

    assertClearedCookie(globalLogout.headers);

    pass("Global logout and cookie removal");

    // Test 28: No active sessions remain

    const activeSessions = await prisma.session.count({
      where: {
        userId,
        revokedAt: null,
        expiresAt: {
          gt: new Date(),
        },
      },
    });

    assert.equal(activeSessions, 0);

    pass("No active sessions remain");

    // Test 29: Credentialed CORS

    assert.equal(
      firstLogin.response.headers.get(
        "access-control-allow-origin",
      ),
      "http://localhost:5173",
    );

    assert.equal(
      firstLogin.response.headers.get(
        "access-control-allow-credentials",
      ),
      "true",
    );

    pass("Credentialed CORS configuration");

    // Test 30: Secure cache configuration

    for (const response of [
      firstLogin.response,
      profile,
      refresh,
      logout,
      globalLogout,
      missingCsrf,
      reuse,
    ]) {
      assert.equal(
        response.headers.get("cache-control"),
        "no-store",
      );
    }

    pass("Secure cache configuration");

    assert.equal(passedTests, 30);

    console.log("----------------------------------------");
    console.log(
      "ALL 30 AUTHENTICATION REGRESSION TESTS PASSED",
    );
    console.log("----------------------------------------");

  } catch (error) {
    console.error("Authentication regression failed:", error);
    process.exitCode = 1;

  } finally {
    try {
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

    } catch (error) {
      console.error("Server cleanup failed:", error);
      process.exitCode = 1;
    }

    try {
      await prisma.user.deleteMany({
        where: { email },
      });

      console.log("Temporary test data removed");

    } catch (error) {
      console.error("Database cleanup failed:", error);
      process.exitCode = 1;

    } finally {
      await disconnectDatabase();
    }

    console.log("Temporary test server closed");
  }
}

void main().catch((error) => {
  console.error("Test execution failed:", error);
  process.exitCode = 1;
});
