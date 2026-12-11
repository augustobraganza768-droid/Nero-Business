
import {
  revokeSession,
  revokeAllSessions,
  listActiveSessions,
} from "./session.service.js";

export interface LogoutResult {
  success: true;
}

export interface LogoutAllResult {
  success: true;
  revokedSessions: number;
}

export class SessionNotFoundError extends Error {
  constructor() {
    super("Session not found");
    this.name = "SessionNotFoundError";
  }
}

// Close the current session

export async function logoutUser(
  userId: string,
  sessionId: string,
): Promise<LogoutResult> {
  await revokeSession(
    sessionId,
    userId,
    "USER_LOGOUT",
  );

  return {
    success: true,
  };
}

// Close all sessions belonging to the user

export async function logoutAllDevices(
  userId: string,
): Promise<LogoutAllResult> {
  const revokedSessions =
    await revokeAllSessions(
      userId,
      "USER_LOGOUT_ALL",
    );

  return {
    success: true,
    revokedSessions,
  };
}

// Close a specific session remotely

export async function logoutDevice(
  userId: string,
  targetSessionId: string,
): Promise<LogoutResult> {
  const revoked = await revokeSession(
    targetSessionId,
    userId,
    "REMOTE_LOGOUT",
  );

  if (!revoked) {
    throw new SessionNotFoundError();
  }

  return {
    success: true,
  };
}

// Retrieve active sessions

export async function getUserDevices(
  userId: string,
  currentSessionId: string,
) {
  const sessions = await listActiveSessions(
    userId,
  );

  return sessions.map((session) => ({
    id: session.id,
    ipAddress: session.ipAddress,
    userAgent: session.userAgent,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    lastActivityAt: session.lastActivityAt,
    isCurrentDevice:
      session.id === currentSessionId,
  }));
}
