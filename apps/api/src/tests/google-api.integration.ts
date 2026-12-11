
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { Server } from "node:http";

import { app } from "../app.js";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

const trustedOrigin = "http://localhost:5173";

const challengeHashes: string[] = [];

let server: Server | undefined;
let baseUrl = "";
let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`PASS: ${message}`);
}

interface RequestOptions {
  origin?: string;
  csrf?: string;
  cookie?: string;
  body?: unknown;
}

async function post(
  path: string,
  options: RequestOptions = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: options.origin ?? trustedOrigin,
  };

  if (options.csrf !== "") {
    headers["X-Nero-CSRF"] =
      options.csrf ?? "1";
  }

  if (options.cookie) {
    headers.Cookie = options.cookie;
  }

  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(options.body ?? {}),
  });
}

async function run(): Promise<void> {
  await connectDatabase();

  try {
    server = await new Promise<Server>(
      (resolve, reject) => {
        const instance = app.listen(
          0,
          "127.0.0.1",
          () => resolve(instance),
        );

        instance.once("error", reject);
      },
    );

    const address = server.address();

    assert.ok(
      address && typeof address !== "string",
    );

    baseUrl =
      `http://127.0.0.1:${address.port}/api/v1/auth/google`;

    // 1. Untrusted origin

    const invalidOrigin = await post(
      "/challenge",
      {
        origin: "https://untrusted.example",
      },
    );

    assert.equal(invalidOrigin.status, 403);
    pass("Untrusted origin rejected");

    // 2. Missing CSRF header

    const missingCsrf = await post(
      "/challenge",
      {
        csrf: "",
      },
    );

    assert.equal(missingCsrf.status, 403);
    pass("Missing CSRF header rejected");

    // 3. Challenge creation

    const challenge = await post("/challenge");

    assert.equal(challenge.status, 201);

    const payload = await challenge.json();

    assert.equal(payload.success, true);

    const nonce: string = payload.data.nonce;

    assert.match(nonce, /^[a-f0-9]{64}$/);

    const nonceHash = createHash("sha256")
      .update(nonce)
      .digest("hex");

    challengeHashes.push(nonceHash);

    pass("Google challenge created");

    // 4. Binding cookie

    const cookieHeader =
      challenge.headers.getSetCookie().find(
        (value) =>
          value.startsWith("nero_google_binding="),
      );

    assert.ok(cookieHeader);
    pass("Browser binding cookie issued");

    // 5. HttpOnly

    assert.match(cookieHeader, /HttpOnly/i);
    pass("HttpOnly cookie protection");

    // 6. SameSite

    assert.match(cookieHeader, /SameSite=Strict/i);
    pass("SameSite protection");

    // 7. Cookie path

    assert.match(
      cookieHeader,
      /Path=\/api\/v1\/auth\/google(?:;|$)/i,
    );

    pass("Restricted cookie path");

    // 8. Binding not exposed in JSON

    assert.equal(
      "binding" in payload.data,
      false,
    );

    pass("Binding secret not exposed");

    // 9. Cache protection

    assert.equal(
      challenge.headers.get("cache-control"),
      "no-store",
    );

    pass("Authentication cache protection");

    // 10. Database persistence

    const stored =
      await prisma.googleAuthChallenge.findUnique({
        where: {
          nonceHash,
        },
      });

    assert.ok(stored);
    assert.equal(stored.consumedAt, null);

    pass("Challenge persisted securely");

    // 11. Missing credential

    const missingCredential =
      await post("/login");

    assert.equal(missingCredential.status, 400);

    pass("Missing credential rejected");

    // 12. Missing browser binding

    const missingBinding = await post(
      "/login",
      {
        body: {
          credential: "invalid-token",
        },
      },
    );

    assert.equal(missingBinding.status, 401);

    pass("Missing browser binding rejected");

    // 13. Invalid browser binding

    const invalidBinding = await post(
      "/login",
      {
        cookie: "nero_google_binding=invalid",
        body: {
          credential: "invalid-token",
        },
      },
    );

    assert.equal(invalidBinding.status, 401);

    pass("Invalid browser binding rejected");

    // 14. Credential length validation

    const oversizedCredential = await post(
      "/login",
      {
        body: {
          credential: "a".repeat(16385),
        },
      },
    );

    assert.equal(
      oversizedCredential.status,
      400,
    );

    pass("Oversized credential rejected");

    // 15. CORS

    assert.equal(
      challenge.headers.get(
        "access-control-allow-origin",
      ),
      trustedOrigin,
    );

    assert.equal(
      challenge.headers.get(
        "access-control-allow-credentials",
      ),
      "true",
    );

    pass("Trusted CORS configuration");

    // 16. Invalid binding cleared

    const clearedCookie =
      invalidBinding.headers.getSetCookie().find(
        (value) =>
          value.startsWith("nero_google_binding="),
      );

    assert.ok(clearedCookie);

    assert.match(
      clearedCookie,
      /nero_google_binding=;/,
    );

    pass("Invalid binding cookie cleared");

    console.log("--------------------------------");
    console.log(`${passed}/16 SECURITY TESTS PASSED`);
    console.log("--------------------------------");

  } finally {
    try {
      if (server) {
        const instance = server;

        await new Promise<void>((resolve, reject) => {
          instance.close((error) => {
            if (error) {
              reject(error);
              return;
            }

            resolve();
          });

          instance.closeIdleConnections();
        });
      }
    } finally {
      try {
        await prisma.googleAuthChallenge.deleteMany({
          where: {
            nonceHash: {
              in: challengeHashes,
            },
          },
        });
      } finally {
        await disconnectDatabase();
      }
    }
  }
}

run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
