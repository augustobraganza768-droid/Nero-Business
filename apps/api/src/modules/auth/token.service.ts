
import {
  SignJWT,
  jwtVerify,
} from "jose";

import {
  randomUUID,
  randomBytes,
  createHash,
} from "node:crypto";

import { env } from "../../config/env.js";

const ACCESS_TOKEN_SECRET = Buffer.from(
  env.JWT_ACCESS_SECRET,
  "hex",
);

const JWT_ALGORITHM = "HS256";

export interface AccessTokenPayload {
  userId: string;
  sessionId: string;
  tokenId: string;
}

export async function generateAccessToken(
  userId: string,
  sessionId: string,
): Promise<string> {
  return new SignJWT({
    sid: sessionId,
    tokenType: "access",
  })
    .setProtectedHeader({
      alg: JWT_ALGORITHM,
      typ: "JWT",
    })
    .setSubject(userId)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt()
    .setJti(randomUUID())
    .setExpirationTime(env.JWT_ACCESS_EXPIRES_IN)
    .sign(ACCESS_TOKEN_SECRET);
}

export async function verifyAccessToken(
  token: string,
): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(
    token,
    ACCESS_TOKEN_SECRET,
    {
      algorithms: [JWT_ALGORITHM],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      typ: "JWT",
      requiredClaims: [
        "sub",
        "sid",
        "jti",
        "iat",
        "exp",
        "tokenType",
      ],
    },
  );

  if (
    typeof payload.sub !== "string" ||
    !payload.sub ||
    typeof payload.sid !== "string" ||
    !payload.sid ||
    typeof payload.jti !== "string" ||
    !payload.jti ||
    payload.tokenType !== "access"
  ) {
    throw new Error("Invalid access token payload");
  }

  return {
    userId: payload.sub,
    sessionId: payload.sid,
    tokenId: payload.jti,
  };
}

export function generateRefreshToken(): string {
  return randomBytes(64).toString("hex");
}

export function hashRefreshToken(
  token: string,
): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

export function getRefreshTokenExpiration(): Date {
  const milliseconds =
    env.REFRESH_TOKEN_EXPIRES_DAYS *
    24 *
    60 *
    60 *
    1000;

  return new Date(Date.now() + milliseconds);
}
