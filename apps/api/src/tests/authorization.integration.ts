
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
  getUserPermissions,
  hasPermission,
  hasAllPermissions,
  hasAnyPermission,
} from "../modules/permissions/authorization.service.js";

import {
  PERMISSIONS,
} from "../modules/permissions/permissions.catalog.js";

async function main(): Promise<void> {
  const testId = randomUUID();

  const userIds: string[] = [];
  const organizationIds: string[] = [];

  try {
    await connectDatabase();

    console.log("----------------------------------------");
    console.log("NERO BUSINESS - Authorization Tests");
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
      name: "Test Company A",
      slug: `company-a-${testId}`,
      ownerId: owner.id,
    });

    organizationIds.push(companyA.organization.id);

    const companyB = await createOrganization({
      name: "Test Company B",
      slug: `company-b-${testId}`,
      ownerId: employee.id,
    });

    organizationIds.push(companyB.organization.id);

    const employeeRole = await prisma.role.findUniqueOrThrow({
      where: {
        organizationId_name: {
          organizationId: companyA.organization.id,
          name: "Employee",
        },
      },
    });

    const employeeMembership = await prisma.membership.create({
      data: {
        organizationId: companyA.organization.id,
        userId: employee.id,
        status: "ACTIVE",
      },
    });

    await prisma.membershipRole.create({
      data: {
        organizationId: companyA.organization.id,
        membershipId: employeeMembership.id,
        roleId: employeeRole.id,
      },
    });

    const ownerContext = {
      userId: owner.id,
      organizationId: companyA.organization.id,
    };

    const employeeContext = {
      userId: employee.id,
      organizationId: companyA.organization.id,
    };

    // Test 1: Owner permissions

    const ownerPermissions =
      await getUserPermissions(ownerContext);

    assert.deepEqual(
      [...ownerPermissions].sort(),
      PERMISSIONS.map((permission) => permission.code).sort(),
    );

    console.log("PASS 01: Owner has all permissions");

    // Test 2: Authorized employee

    assert.equal(
      await hasPermission(
        employeeContext,
        "notifications.read",
      ),
      true,
    );

    console.log("PASS 02: Employee permission granted");

    // Test 3: Insufficient permissions

    assert.equal(
      await hasPermission(
        employeeContext,
        "finance.approve",
      ),
      false,
    );

    console.log("PASS 03: Unauthorized permission denied");

    // Test 4: Tenant isolation

    assert.equal(
      await hasPermission(
        {
          userId: owner.id,
          organizationId: companyB.organization.id,
        },
        "dashboard.read",
      ),
      false,
    );

    console.log("PASS 04: Cross-organization access denied");

    // Test 5: Independent roles

    assert.equal(
      await hasPermission(
        {
          userId: employee.id,
          organizationId: companyB.organization.id,
        },
        "finance.approve",
      ),
      true,
    );

    console.log("PASS 05: Independent organization roles");

    // Test 6: Multiple required permissions

    assert.equal(
      await hasAllPermissions(ownerContext, [
        "customers.read",
        "finance.read",
        "inventory.read",
      ]),
      true,
    );

    assert.equal(
      await hasAllPermissions(employeeContext, [
        "notifications.read",
        "finance.read",
      ]),
      false,
    );

    console.log("PASS 06: All-permissions validation");

    // Test 7: At least one permission

    assert.equal(
      await hasAnyPermission(employeeContext, [
        "finance.read",
        "notifications.read",
      ]),
      true,
    );

    assert.equal(
      await hasAnyPermission(employeeContext, [
        "finance.read",
        "roles.assign",
      ]),
      false,
    );

    console.log("PASS 07: Any-permission validation");

    // Test 8: Suspended membership

    await prisma.membership.update({
      where: { id: employeeMembership.id },
      data: { status: "SUSPENDED" },
    });

    assert.equal(
      await hasPermission(
        employeeContext,
        "notifications.read",
      ),
      false,
    );

    console.log("PASS 08: Suspended membership denied");

    // Test 9: Inactive user

    await prisma.user.update({
      where: { id: owner.id },
      data: { isActive: false },
    });

    assert.equal(
      await hasPermission(ownerContext, "dashboard.read"),
      false,
    );

    console.log("PASS 09: Inactive user denied");

    await prisma.user.update({
      where: { id: owner.id },
      data: { isActive: true },
    });

    // Test 10: Suspended organization

    await prisma.organization.update({
      where: { id: companyA.organization.id },
      data: { status: "SUSPENDED" },
    });

    assert.equal(
      await hasPermission(ownerContext, "dashboard.read"),
      false,
    );

    console.log("PASS 10: Suspended organization denied");

    console.log("----------------------------------------");
    console.log("ALL 10 AUTHORIZATION TESTS PASSED");
    console.log("----------------------------------------");
  } catch (error) {
    console.error("Authorization tests failed:", error);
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
