
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import type { Server } from "node:http";

import { app } from "../app.js";
import { env } from "../config/env.js";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  hashPassword,
} from "../modules/auth/password.service.js";

import {
  createSession,
  revokeSession,
} from "../modules/auth/session.service.js";

import {
  consumeGoogleChallenge,
} from "../modules/auth/google-challenge.service.js";

const email =
  `google-link-${randomUUID()}@example.test`;

const password = "NeroBusinessSecurity2026!";

let server: Server | undefined;
let connected = false;
let baseUrl = "";
let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`PASS ${passed}/15 - ${message}`);
}

async function request(
  path: string,
  token?: string,
  body: unknown = {},
  csrf = true,
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: "http://localhost:5173",
  };

  if (csrf) {
    headers["X-Nero-CSRF"] = "1";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return fetch(
    `${baseUrl}/api/v1/auth${path}`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    },
  );
}

async function run(): Promise<void> {
  assert.equal(env.NODE_ENV, "development");

  await connectDatabase();
  connected = true;

  const user = await prisma.user.create({
    data: {
      email,
      firstName: "Nero",
      lastName: "GoogleLinkTest",
      passwordHash: await hashPassword(password),
      emailVerifiedAt: new Date(),
      isActive: true,
    },
  });

  const session = await createSession({
    userId: user.id,
  });

  const secondSession = await createSession({
    userId: user.id,
  });

  const token = session.accessToken;

  server = await new Promise<Server>(
    (resolve, reject) => {
      const instance = app.listen(
        0,
        "127.0.0.1",
      );

      instance.once(
        "listening",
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
    `http://127.0.0.1:${address.port}`;

  console.log("\nNERO BUSINESS");
  console.log("GOOGLE LINK API SECURITY TESTS\n");

  // 1. Anonymous challenge rejected.

  const anonymous = await request(
    "/google/link/challenge",
  );

  assert.equal(anonymous.status, 401);

  pass("Anonymous challenge rejected");

  // 2. Anonymous linking rejected.

  const anonymousLink = await request(
    "/google/link",
  );

  assert.equal(anonymousLink.status, 401);

  pass("Anonymous linking rejected");

  // 3. CSRF protection.

  const csrfRejected = await request(
    "/google/link/challenge",
    token,
    {},
    false,
  );

  assert.equal(csrfRejected.status, 403);

  pass("CSRF protection enforced");

  // 4. Verified email required.

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: null },
  });

  const unverified = await request(
    "/google/link/challenge",
    token,
  );

  assert.equal(unverified.status, 403);

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });

  pass("Unverified account rejected");

  // 5. Recent authentication required.

  await prisma.session.update({
    where: { id: session.sessionId },
    data: {
      createdAt: new Date(
        Date.now() - 6 * 60 * 1000,
      ),
      reauthenticatedAt: null,
    },
  });

  const stale = await request(
    "/google/link/challenge",
    token,
  );

  assert.equal(stale.status, 403);

  pass("Expired authentication window rejected");

  // 6. Restore recent authentication.

  const reauth = await request(
    "/reauthenticate",
    token,
    { password },
  );

  assert.equal(reauth.status, 200);

  pass("Password reauthentication successful");

  // 7. Create protected challenge.

  const challengeResponse = await request(
    "/google/link/challenge",
    token,
  );

  assert.equal(challengeResponse.status, 201);

  const challengeBody =
    await challengeResponse.json();

  const {
    nonce,
    binding,
    expiresAt,
  } = challengeBody.data;

  assert.match(nonce, /^[a-f0-9]{64}$/);
  assert.match(binding, /^[a-f0-9]{64}$/);

  assert.ok(
    new Date(expiresAt).getTime() > Date.now(),
  );

  assert.equal(
    challengeResponse.headers.get("cache-control"),
    "no-store",
  );

  pass("Protected challenge created successfully");

  // 8. Secure database storage.

  const nonceHash = createHash("sha256")
    .update(nonce)
    .digest("hex");

  const bindingHash = createHash("sha256")
    .update(binding)
    .digest("hex");

  const storedChallenge =
    await prisma.googleAuthChallenge.findUniqueOrThrow({
      where: { nonceHash },
    });

  assert.equal(
    storedChallenge.bindingHash,
    bindingHash,
  );

  assert.equal(
    storedChallenge.purpose,
    "LINK_ACCOUNT",
  );

  assert.equal(storedChallenge.userId, user.id);

  assert.equal(
    storedChallenge.sessionId,
    session.sessionId,
  );

  assert.equal(
    storedChallenge.consumedAt,
    null,
  );

  pass("Challenge stored securely with context");

  // 9. Login purpose cannot consume link challenge.

  assert.equal(
    await consumeGoogleChallenge(
      nonce,
      binding,
    ),
    false,
  );

  pass("Challenge purpose isolation enforced");

  // 10. Different session rejected.

  assert.equal(
    await consumeGoogleChallenge(
      nonce,
      binding,
      {
        purpose: "LINK_ACCOUNT",
        userId: user.id,
        sessionId: secondSession.sessionId,
      },
    ),
    false,
  );

  pass("Challenge session isolation enforced");

  // 11. Invalid request rejected.

  const invalid = await request(
    "/google/link",
    token,
    {},
  );

  assert.equal(invalid.status, 400);

  pass("Invalid request body rejected");

  // 12. Incorrect password rejected.

  const incorrect = await request(
    "/google/link",
    token,
    {
      password: "IncorrectPassword2026!",
      credential: "invalid-test-credential",
      binding,
    },
  );

  assert.equal(incorrect.status, 403);

  pass("Incorrect password rejected");

  // 13. Invalid Google credential rejected.

  const invalidCredential = await request(
    "/google/link",
    token,
    {
      password,
      credential: "invalid-test-credential",
      binding,
    },
  );

  assert.equal(invalidCredential.status, 403);

  const identities =
    await prisma.externalIdentity.count({
      where: { userId: user.id },
    });

  assert.equal(identities, 0);

  pass("Invalid Google credential cannot link account");

  // 14. Account-level rate limiting.

  for (let attempt = 0; attempt < 2; attempt++) {
    const failed = await request(
      "/google/link",
      token,
      {
        password: "IncorrectPassword2026!",
        credential: "invalid-test-credential",
        binding,
      },
    );

    assert.equal(failed.status, 403);
  }

  const limited = await request(
    "/google/link",
    secondSession.accessToken,
    {
      password,
      credential: "invalid-test-credential",
      binding,
    },
  );

  assert.equal(limited.status, 429);

  const limitedBody = await limited.json();

  assert.equal(
    limitedBody.error.code,
    "GOOGLE_LINK_RATE_LIMIT",
  );

  pass("Account-level rate limiting enforced");

  // 15. Revoked session rejected.

  await revokeSession(
    session.sessionId,
    user.id,
    "SECURITY_TEST",
  );

  const revoked = await request(
    "/google/link/challenge",
    token,
  );

  assert.equal(revoked.status, 401);

  assert.equal(
    await consumeGoogleChallenge(
      nonce,
      binding,
      {
        purpose: "LINK_ACCOUNT",
        userId: user.id,
        sessionId: session.sessionId,
      },
    ),
    false,
  );

  pass("Revoked session cannot link Google account");

  console.log(
    `\n${passed}/15 API SECURITY TESTS PASSED\n`,
  );
}

async function cleanup(): Promise<void> {
  try {
    if (server) {
      const activeServer = server;

      await new Promise<void>(
        (resolve, reject) => {
          activeServer.close((error) => {
            if (error) reject(error);
            else resolve();
          });

          activeServer.closeIdleConnections();
        },
      );
    }
  } finally {
    if (connected) {
      try {
        const user = await prisma.user.findUnique({
          where: { email },
          select: { id: true },
        });

        if (user) {
          await prisma.googleAuthChallenge.deleteMany({
            where: { userId: user.id },
          });

          await prisma.user.delete({
            where: { id: user.id },
          });
        }
      } finally {
        await disconnectDatabase();
      }
    }
  }
}

run()
  .catch((error: unknown) => {
    console.error("API SECURITY TEST FAILED:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await cleanup();
    } catch (error: unknown) {
      console.error("Cleanup failed:", error);
      process.exitCode = 1;
    }
  });
