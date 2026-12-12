
import type { Server } from "node:http";

import { app } from "./app.js";
import { env } from "./config/env.js";

import {
  connectDatabase,
  disconnectDatabase,
} from "./config/database.js";

import {
  startGoogleMaintenance,
  stopGoogleMaintenance,
} from "./modules/auth/google-maintenance.service.js";

let server: Server | undefined;
let shuttingDown = false;

async function shutdown(
  reason: string,
  exitCode = 0,
): Promise<void> {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  console.log(`Shutdown requested: ${reason}`);

  const timeout = setTimeout(() => {
    console.error("Shutdown timeout exceeded");
    process.exit(1);
  }, 15000);

  timeout.unref();

  try {
    if (server?.listening) {
      const currentServer = server;

      await new Promise<void>((resolve, reject) => {
        currentServer.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });

        currentServer.closeIdleConnections();
      });
    }
  } catch (error: unknown) {
    console.error("HTTP shutdown error:", error);
    exitCode = 1;
  }

  try {
    await stopGoogleMaintenance();
    await disconnectDatabase();

    console.log("PostgreSQL disconnected");
    console.log("Nero Business stopped safely");
  } catch (error: unknown) {
    console.error("Shutdown error:", error);
    exitCode = 1;
  } finally {
    clearTimeout(timeout);
    process.exitCode = exitCode;
  }
}

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();

    server = app.listen(
      env.PORT,
      env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
    );

    server.once("listening", () => {
        startGoogleMaintenance();

        console.log("--------------------------------");
        console.log("NERO BUSINESS - Enterprise Edition");
        console.log("--------------------------------");
        console.log(`Environment: ${env.NODE_ENV}`);
        console.log(`Server: http://localhost:${env.PORT}`);
        console.log(`Health: http://localhost:${env.PORT}/api/v1/health`);
        console.log("Database: Connected");
        console.log("Google Identity: Configured");
        console.log("Maintenance: Active");
        console.log("Status: Operational");
        console.log("--------------------------------");
    });

    server.on("error", (error) => {
      console.error("Server error:", error);
      void shutdown("SERVER_ERROR", 1);
    });
  } catch (error: unknown) {
    console.error("Startup error:", error);
    await shutdown("STARTUP_ERROR", 1);
  }
}

process.once("SIGINT", () => {
  void shutdown("SIGINT");
});

process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});

void bootstrap();
