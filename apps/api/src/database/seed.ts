
import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  PERMISSIONS,
} from "../modules/permissions/permissions.catalog.js";

async function seedPermissions(): Promise<void> {
  console.log("Initializing permission catalog...");

  await prisma.$transaction(
    PERMISSIONS.map((permission) =>
      prisma.permission.upsert({
        where: {
          code: permission.code,
        },
        update: {
          module: permission.module,
          action: permission.action,
          description: permission.description,
        },
        create: {
          code: permission.code,
          module: permission.module,
          action: permission.action,
          description: permission.description,
        },
      }),
    ),
  );

  const total = await prisma.permission.count();

  console.log(`Catalog synchronized: ${PERMISSIONS.length}`);
  console.log(`Total permissions in database: ${total}`);
}

async function main(): Promise<void> {
  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Database Seed");
    console.log("----------------------------------------");

    await seedPermissions();

    console.log("Database seed completed successfully");
  } catch (error) {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

void main();
