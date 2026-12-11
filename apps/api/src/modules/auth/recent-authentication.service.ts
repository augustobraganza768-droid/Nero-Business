
import { prisma } from "../../config/database.js";

export const RECENT_AUTHENTICATION_MAX_AGE_MS =
  5 * 60 * 1000;

export interface RecentAuthenticationContext {
  userId: string;
  sessionId: string;
}

export class RecentAuthenticationRequiredError
  extends Error {
  constructor() {
    super("Recent authentication required");

    this.name =
      "RecentAuthenticationRequiredError";
  }
}

export async function hasRecentAuthentication(
  context: RecentAuthenticationContext,
): Promise<boolean> {
  const now = new Date();

  const session = await prisma.session.findFirst({
    where: {
      id: context.sessionId,
      userId: context.userId,
      revokedAt: null,
      expiresAt: {
        gt: now,
      },
      user: {
        isActive: true,
        emailVerifiedAt: {
          not: null,
        },
      },
    },
    select: {
      createdAt: true,
      reauthenticatedAt: true,
    },
  });

  if (!session) {
    return false;
  }

  const lastAuthentication =
    session.reauthenticatedAt ??
    session.createdAt;

  const authenticationAge =
    now.getTime() - lastAuthentication.getTime();

  return (
    authenticationAge >= 0 &&
    authenticationAge <=
      RECENT_AUTHENTICATION_MAX_AGE_MS
  );
}

export async function assertRecentAuthentication(
  context: RecentAuthenticationContext,
): Promise<void> {
  const recentlyAuthenticated =
    await hasRecentAuthentication(context);

  if (!recentlyAuthenticated) {
    throw new RecentAuthenticationRequiredError();
  }
}
