
import type { Prisma } from "../../generated/prisma/client.js";

import { DEFAULT_ROLES } from "./roles.catalog.js";

export async function initializeOrganizationRoles(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<void> {
  const organization = await tx.organization.findUnique({
    where: {
      id: organizationId,
    },
  });

  if (!organization) {
    throw new Error("Organization not found");
  }

  const permissions = await tx.permission.findMany();

  const permissionMap = new Map(
    permissions.map((permission) => [
      permission.code,
      permission.id,
    ]),
  );

  for (const definition of DEFAULT_ROLES) {
    const permissionIds = definition.permissions.map(
      (code) => {
        const permissionId = permissionMap.get(code);

        if (!permissionId) {
          throw new Error(`Missing permission: ${code}`);
        }

        return permissionId;
      },
    );

    const existingRole = await tx.role.findUnique({
      where: {
        organizationId_name: {
          organizationId,
          name: definition.name,
        },
      },
    });

    if (existingRole) {
      throw new Error(
        `Role already exists: ${definition.name}`,
      );
    }

    const role = await tx.role.create({
      data: {
        organizationId,
        name: definition.name,
        description: definition.description,
        isSystem: definition.isSystem,
      },
    });

    await tx.rolePermission.createMany({
      data: permissionIds.map((permissionId) => ({
        roleId: role.id,
        permissionId,
      })),
    });
  }
}

