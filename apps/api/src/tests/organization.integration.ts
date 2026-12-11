
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";

import {
  createOrganization,
} from "../modules/organizations/organizations.service.js";

import {
  DEFAULT_ROLES,
} from "../modules/permissions/roles.catalog.js";

async function main(): Promise<void> {
  const testId = randomUUID();

  let userId: string | undefined;
  let organizationId: string | undefined;

  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Integration Test");
    console.log("----------------------------------------");

    const user = await prisma.user.create({
      data: {
        email: `test-${testId}@example.com`,
        firstName: "Test",
        lastName: "Owner",
        isActive: true,
      },
    });

    userId = user.id;

    console.log("PASS: Test user created");

    const result = await createOrganization({
      name: "Nero Integration Test",
      slug: `nero-test-${testId}`,
      description: "Temporary integration test",
      ownerId: user.id,
    });

    organizationId = result.organization.id;

    assert.equal(result.organization.status, "ACTIVE");

    console.log("PASS: Organization created");

    const roles = await prisma.role.findMany({
      where: {
        organizationId,
      },
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
      },
    });

    assert.equal(roles.length, DEFAULT_ROLES.length);

    console.log("PASS: All seven roles created");

    for (const definition of DEFAULT_ROLES) {
      const role = roles.find(
        (item) => item.name === definition.name,
      );

      assert.ok(role);

      const actualPermissions = role.permissions
        .map((item) => item.permission.code)
        .sort();

      assert.deepEqual(
        actualPermissions,
        [...definition.permissions].sort(),
      );
    }

    console.log("PASS: Role permissions verified");

    const membership = await prisma.membership.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId: user.id,
        },
      },
      include: {
        roles: {
          include: {
            role: true,
          },
        },
      },
    });

    assert.ok(membership);
    assert.equal(membership.status, "ACTIVE");
    assert.equal(membership.roles.length, 1);
    assert.equal(membership.roles[0]?.role.name, "Owner");

    console.log("PASS: Owner membership verified");

    console.table(
      roles.map((role) => ({
        role: role.name,
        permissions: role.permissions.length,
      })),
    );

    console.log("ALL INTEGRATION CHECKS PASSED");
  } catch (error) {
    console.error("Integration test failed:", error);
    process.exitCode = 1;
  } finally {
    try {
      if (organizationId) {
        await prisma.$transaction([
          prisma.membershipRole.deleteMany({
            where: { organizationId },
          }),
          prisma.membership.deleteMany({
            where: { organizationId },
          }),
          prisma.role.deleteMany({
            where: { organizationId },
          }),
          prisma.organization.delete({
            where: { id: organizationId },
          }),
        ]);
      }

      if (userId) {
        await prisma.user.delete({
          where: { id: userId },
        });
      }

      console.log("Test data cleaned successfully");
    } catch (error) {
      console.error("Test cleanup failed:", error);
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  }
}

void main();

