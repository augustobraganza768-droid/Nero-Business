
import {
  cleanupGoogleChallenges,
} from "./google-challenge.service.js";

import {
  cleanupEmailVerificationTokens,
} from "./email-verification.service.js";

import {
  cleanupPasswordRecoveryTokens,
} from "./password-recovery.service.js";

import {
  cleanupLoginProtections,
} from "./login-protection.service.js";

const MAINTENANCE_INTERVAL_MS = 15 * 60 * 1000;

let maintenanceTimer:
  ReturnType<typeof setInterval> | undefined;

let activeMaintenance: Promise<void> | undefined;

async function runMaintenance(): Promise<void> {
  const tasks = [
    {
      name: "Google authentication challenges",
      cleanup: cleanupGoogleChallenges,
    },
    {
      name: "Email verification tokens",
      cleanup: cleanupEmailVerificationTokens,
    },
    {
      name: "Password recovery tokens",
      cleanup: cleanupPasswordRecoveryTokens,
    },
    {
      name: "Login protection records",
      cleanup: cleanupLoginProtections,
    },
  ];

  for (const task of tasks) {
    try {
      const removed = await task.cleanup();

      if (removed > 0) {
        console.log(
          `[AUTH MAINTENANCE] ${task.name}: ${removed} expired records removed`,
        );
      }
    } catch {
      console.error(
        `[AUTH MAINTENANCE] ${task.name}: cleanup failed`,
      );
    }
  }
}

function executeMaintenance(): void {
  if (activeMaintenance) {
    return;
  }

  activeMaintenance = runMaintenance()
    .catch(() => {
      console.error(
        "[AUTH MAINTENANCE] Unexpected maintenance error",
      );
    })
    .finally(() => {
      activeMaintenance = undefined;
    });
}

export function startGoogleMaintenance(): void {
  if (maintenanceTimer) {
    return;
  }

  console.log(
    "[AUTH MAINTENANCE] Authentication maintenance started",
  );

  executeMaintenance();

  maintenanceTimer = setInterval(
    executeMaintenance,
    MAINTENANCE_INTERVAL_MS,
  );

  maintenanceTimer.unref();
}

export async function stopGoogleMaintenance(): Promise<void> {
  if (maintenanceTimer) {
    clearInterval(maintenanceTimer);
    maintenanceTimer = undefined;
  }

  if (activeMaintenance) {
    await activeMaintenance;
  }

  console.log(
    "[AUTH MAINTENANCE] Authentication maintenance stopped",
  );
}
