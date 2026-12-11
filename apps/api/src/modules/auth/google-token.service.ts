
import { OAuth2Client } from "google-auth-library";

import { env } from "../../config/env.js";

import {
  consumeGoogleChallenge,
  type GoogleChallengeContext,
} from "./google-challenge.service.js";

const googleClient = new OAuth2Client(
  env.GOOGLE_CLIENT_ID,
);

export interface GoogleIdentity {
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export class InvalidGoogleCredentialError
  extends Error {
  constructor() {
    super("Invalid Google credential");
    this.name = "InvalidGoogleCredentialError";
  }
}

export async function verifyGoogleCredential(
  credential: string,
  binding: string,
  context: GoogleChallengeContext = {
    purpose: "LOGIN",
  },
): Promise<GoogleIdentity> {
  if (
    typeof credential !== "string" ||
    credential.length === 0 ||
    credential.length > 16384 ||
    !/^[a-f0-9]{64}$/.test(binding)
  ) {
    throw new InvalidGoogleCredentialError();
  }

  const ticket = await googleClient
    .verifyIdToken({
      idToken: credential,
      audience: env.GOOGLE_CLIENT_ID,
    })
    .catch(() => {
      throw new InvalidGoogleCredentialError();
    });

  const payload = ticket.getPayload();

  if (
    !payload ||
    !payload.sub ||
    !payload.email ||
    payload.email_verified !== true ||
    !payload.nonce ||
    ![
      "accounts.google.com",
      "https://accounts.google.com",
    ].includes(payload.iss)
  ) {
    throw new InvalidGoogleCredentialError();
  }

  const email = payload.email.trim().toLowerCase();

  if (
    email.length === 0 ||
    email.length > 254 ||
    payload.sub.length > 255
  ) {
    throw new InvalidGoogleCredentialError();
  }

  const challengeAccepted =
    await consumeGoogleChallenge(
      payload.nonce,
      binding,
      context,
    );

  if (!challengeAccepted) {
    throw new InvalidGoogleCredentialError();
  }

  return {
    providerAccountId: payload.sub,

    email,

    emailVerified: true,

    firstName:
      payload.given_name?.trim().slice(0, 80) ||
      "Google",

    lastName:
      payload.family_name?.trim().slice(0, 80) ||
      "User",

    displayName:
      payload.name?.trim().slice(0, 160) || null,

    avatarUrl:
      payload.picture?.startsWith("https://") &&
      payload.picture.length <= 2048
        ? payload.picture
        : null,
  };
}
