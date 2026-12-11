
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
  canGrantPermissions,
  canAssignRole,
} from "../modules/permissions/privilege.service.js";

async function main(): Promise<void> {
  const testId = randomUUID();

  const userIds: string[] = [];
  const organizationIds: string[] = [];

  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Privilege Security Tests");
    console.log("----------------------------------------");

    const owner = await prisma.user.create({
      data: {
        email: `owner-${testId}@example.com`,
        firstName: "Test",
        lastName: "Owner",
      },
    });

    userIds.push(owner.id);

    const employee = await prisma.user.create({
      data: {
        email: `employee-${testId}@example.com`,
        firstName: "Test",
        lastName: "Employee",
      },
    });

    userIds.push(employee.id);

    const companyA = await createOrganization({
      name: "Privilege Test Company A",
      slug: `privilege-a-${testId}`,
      ownerId: owner.id,
    });

    organizationIds.push(companyA.organization.id);

    const companyB = await createOrganization({
      name: "Privilege Test Company B",
      slug: `privilege-b-${testId}`,
      ownerId: employee.id,
    });

    organizationIds.push(companyB.organization.id);

    const organizationId = companyA.organization.id;

    const employeeRole = await prisma.role.findUniqueOrThrow({
      where: {
        organizationId_name: {
          organizationId,
          name: "Employee",
        },
      },
    });

    const accountantRole = await prisma.role.findUniqueOrThrow({
      where: {
        organizationId_name: {
          organizationId,
          name: "Accountant",
        },
      },
    });

    const membership = await prisma.membership.create({
      data: {
        organizationId,
        userId: employee.id,
        status: "ACTIVE",
      },
    });

    await prisma.membershipRole.create({
      data: {
        organizationId,
        membershipId: membership.id,
        roleId: employeeRole.id,
      },
    });

    const ownerContext = {
      userId: owner.id,
      organizationId,
    };

    const employeeContext = {
      userId: employee.id,
      organizationId,
    };

    // Test 1: Owner can grant permissions

    assert.equal(
      (await canGrantPermissions(
        ownerContext,
        ["customers.read", "finance.read"],
        "roles.create",
      )).allowed,
      true,
    );

    console.log("PASS 01: Owner can grant permissions");

    // Test 2: Employee cannot grant permissions

    assert.equal(
      (await canGrantPermissions(
        employeeContext,
        ["finance.approve"],
        "roles.create",
      )).allowed,
      false,
    );

    console.log("PASS 02: Unauthorized permission grant denied");

    // Test 3: Owner can assign Employee role

    assert.equal(
      (await canAssignRole(
        ownerContext,
        employeeRole.id,
      )).allowed,
      true,
    );

    console.log("PASS 03: Employee role assignment allowed");

    // Test 4: Owner can assign Accountant role

    assert.equal(
      (await canAssignRole(
        ownerContext,
        accountantRole.id,
      )).allowed,
      true,
    );

    console.log("PASS 04: Accountant role assignment allowed");

    // Test 5: Employee cannot assign roles

    assert.equal(
      (await canAssignRole(
        employeeContext,
        accountantRole.id,
      )).allowed,
      false,
    );

    console.log("PASS 05: Unauthorized role assignment denied");

    // Test 6: Owner role is protected

    assert.equal(
      (await canAssignRole(
        ownerContext,
        companyA.ownerRole.id,
      )).allowed,
      false,
    );

    console.log("PASS 06: Owner role protected");

    // Test 7: Cross-organization role assignment

    assert.equal(
      (await canAssignRole(
        ownerContext,
        companyB.ownerRole.id,
      )).allowed,
      false,
    );

    console.log("PASS 07: Cross-organization role denied");

    // Create a limited role administrator

    const limitedPermissions =
      await prisma.permission.findMany({
        where: {
          code: {
            in: [
              "roles.create",
              "roles.update",
              "roles.assign",
              "customers.read",
            ],
          },
        },
      });

    assert.equal(limitedPermissions.length, 4);

    const limitedRole = await prisma.role.create({
      data: {
        organizationId,
        name: "Limited Role Administrator",
        isSystem: false,
      },
    });

    await prisma.rolePermission.createMany({
      data: limitedPermissions.map((permission) => ({
        roleId: limitedRole.id,
        permissionId: permission.id,
      })),
    });

    await prisma.membershipRole.create({
      data: {
        organizationId,
        membershipId: membership.id,
        roleId: limitedRole.id,
      },
    });

    // Test 8: Delegation of owned permissions

    assert.equal(
      (await canGrantPermissions(
        employeeContext,
        ["customers.read"],
        "roles.create",
      )).allowed,
      true,
    );

    console.log("PASS 08: Limited permission delegation allowed");

    // Test 9: Privilege escalation through role creation

    assert.equal(
      (await canGrantPermissions(
        employeeContext,
        ["finance.approve"],
        "roles.create",
      )).allowed,
      false,
    );

    console.log("PASS 09: Privilege escalation denied");

    // Test 10: Privilege escalation through role assignment

    assert.equal(
      (await canAssignRole(
        employeeContext,
        accountantRole.id,
      )).allowed,
      false,
    );

    console.log("PASS 10: Higher privilege role denied");

    // Test 11: Privilege escalation through role updates

    assert.equal(
      (await canGrantPermissions(
        employeeContext,
        ["finance.approve"],
        "roles.update",
      )).allowed,
      false,
    );

    console.log("PASS 11: Unauthorized role update denied");

    // Test 12: Suspended membership

    await prisma.membership.update({
      where: {
        id: membership.id,
      },
      data: {
        status: "SUSPENDED",
      },
    });

    assert.equal(
      (await canAssignRole(
        employeeContext,
        employeeRole.id,
      )).allowed,
      false,
    );

    console.log("PASS 12: Suspended actor denied");

    console.log("----------------------------------------");
    console.log("ALL 12 PRIVILEGE SECURITY TESTS PASSED");
    console.log("----------------------------------------");
  } catch (error) {
    console.error("Privilege security tests failed:", error);
    process.exitCode = 1;
  } finally {
    try {
      await prisma.$transaction([
        prisma.membershipRole.deleteMany({
          where: {
            organizationId: { in: organizationIds },
          },
        }),

        prisma.membership.deleteMany({
          where: {
            organizationId: { in: organizationIds },
          },
        }),

        prisma.role.deleteMany({
          where: {
            organizationId: { in: organizationIds },
          },
        }),

        prisma.organization.deleteMany({
          where: {
            id: { in: organizationIds },
          },
        }),

        prisma.user.deleteMany({
          where: {
            id: { in: userIds },
          },
        }),
      ]);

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
