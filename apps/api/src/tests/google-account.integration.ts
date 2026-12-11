
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  loginWithGoogleIdentity,
  GoogleAccountConflictError,
  GoogleAccountUnavailableError,
} from "../modules/auth/google-account.service.js";

import {
  linkGoogleIdentity,
} from "../modules/auth/google-link.service.js";

import type {
  GoogleIdentity,
} from "../modules/auth/google-token.service.js";

const testId = randomUUID();

const email =
  `google-${testId}@example.com`;

const secondEmail =
  `local-${testId}@example.com`;

const identity: GoogleIdentity = {
  providerAccountId: randomUUID(),
  email,
  emailVerified: true,
  firstName: "Google",
  lastName: "Test",
  displayName: "Google Test",
  avatarUrl: null,
};

async function run(): Promise<void> {
  await connectDatabase();

  try {
    const first =
      await loginWithGoogleIdentity(identity);

    assert.ok(first.user.id);
    console.log("PASS: Google user registration");

    assert.ok(first.tokens.accessToken);
    assert.ok(first.tokens.refreshToken);
    console.log("PASS: Session generation");

    const storedUser =
      await prisma.user.findUniqueOrThrow({
        where: {
          id: first.user.id,
        },
      });

    assert.equal(storedUser.passwordHash, null);
    console.log("PASS: Passwordless Google account");

    const storedIdentity =
      await prisma.externalIdentity.findUnique({
        where: {
          provider_providerAccountId: {
            provider: "GOOGLE",
            providerAccountId:
              identity.providerAccountId,
          },
        },
      });

    assert.equal(
      storedIdentity?.userId,
      first.user.id,
    );
    console.log("PASS: External identity persistence");

    const second =
      await loginWithGoogleIdentity(identity);

    assert.equal(
      first.user.id,
      second.user.id,
    );
    console.log("PASS: Returning Google user");

    assert.notEqual(
      first.tokens.sessionId,
      second.tokens.sessionId,
    );
    console.log("PASS: Independent sessions");

    await assert.rejects(
      () =>
        loginWithGoogleIdentity({
          ...identity,
          emailVerified: false,
        }),
      GoogleAccountUnavailableError,
    );
    console.log("PASS: Unverified email rejected");

    const localUser = await prisma.user.create({
      data: {
        email: secondEmail,
        firstName: "Local",
        lastName: "Test",
        isActive: true,
      },
    });

    const localIdentity: GoogleIdentity = {
      ...identity,
      email: secondEmail,
      providerAccountId: randomUUID(),
    };

    await assert.rejects(
      () => loginWithGoogleIdentity(localIdentity),
      GoogleAccountConflictError,
    );
    console.log("PASS: Automatic linking blocked");

    await assert.rejects(
      () => linkGoogleIdentity(
        localUser.id,
        identity,
      ),
      GoogleAccountConflictError,
    );
    console.log("PASS: Different email rejected");

    const linked = await linkGoogleIdentity(
      localUser.id,
      localIdentity,
    );

    assert.equal(linked.success, true);
    console.log("PASS: Explicit account linking");

    const linkedLogin =
      await loginWithGoogleIdentity(localIdentity);

    assert.equal(
      linkedLogin.user.id,
      localUser.id,
    );
    console.log("PASS: Linked account login");

    await assert.rejects(
      () => linkGoogleIdentity(localUser.id, {
        ...localIdentity,
        providerAccountId: randomUUID(),
      }),
      GoogleAccountConflictError,
    );
    console.log("PASS: Duplicate provider blocked");

    await prisma.user.update({
      where: {
        id: first.user.id,
      },
      data: {
        isActive: false,
      },
    });

    await assert.rejects(
      () => loginWithGoogleIdentity(identity),
      GoogleAccountUnavailableError,
    );
    console.log("PASS: Inactive account rejected");

    console.log("--------------------------------");
    console.log("13/13 INTEGRATION TESTS PASSED");
    console.log("--------------------------------");
  } finally {
    try {
      await prisma.user.deleteMany({
        where: {
          email: {
            in: [email, secondEmail],
          },
        },
      });
    } finally {
      await disconnectDatabase();
    }
  }
}

run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
