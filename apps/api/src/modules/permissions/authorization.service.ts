
import { prisma } from "../../config/database.js";

import {
  isValidPermission,
  type PermissionCode,
} from "./permissions.catalog.js";

export interface AuthorizationContext {
  userId: string;
  organizationId: string;
}

export async function getUserPermissions(
  context: AuthorizationContext,
): Promise<ReadonlySet<PermissionCode>> {
  const membership = await prisma.membership.findFirst({
    where: {
      userId: context.userId,
      organizationId: context.organizationId,
      status: "ACTIVE",

      user: {
        isActive: true,
      },

      organization: {
        status: "ACTIVE",
      },
    },

    select: {
      roles: {
        select: {
          role: {
            select: {
              organizationId: true,

              permissions: {
                select: {
                  permission: {
                    select: {
                      code: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const permissions = new Set<PermissionCode>();

  if (!membership) {
    return permissions;
  }

  for (const assignment of membership.roles) {
    if (
      assignment.role.organizationId !==
      context.organizationId
    ) {
      continue;
    }

    for (const item of assignment.role.permissions) {
      const code = item.permission.code;

      if (isValidPermission(code)) {
        permissions.add(code);
      }
    }
  }

  return permissions;
}

export async function hasPermission(
  context: AuthorizationContext,
  permission: PermissionCode,
): Promise<boolean> {
  const permissions = await getUserPermissions(context);

  return permissions.has(permission);
}

export async function hasAllPermissions(
  context: AuthorizationContext,
  requiredPermissions: readonly PermissionCode[],
): Promise<boolean> {
  if (requiredPermissions.length === 0) {
    return false;
  }

  const permissions = await getUserPermissions(context);

  return requiredPermissions.every(
    (permission) => permissions.has(permission),
  );
}

export async function hasAnyPermission(
  context: AuthorizationContext,
  requiredPermissions: readonly PermissionCode[],
): Promise<boolean> {
  const permissions = await getUserPermissions(context);

  return requiredPermissions.some(
    (permission) => permissions.has(permission),
  );
}
