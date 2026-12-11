
import { prisma } from "../../config/database.js";

import {
  getUserPermissions,
  type AuthorizationContext,
} from "./authorization.service.js";

import {
  isValidPermission,
  type PermissionCode,
} from "./permissions.catalog.js";

export type PrivilegeDecision =
  | { allowed: true }
  | {
      allowed: false;
      reason: string;
    };

export async function canGrantPermissions(
  context: AuthorizationContext,
  requestedPermissions: readonly PermissionCode[],
  operation: "roles.create" | "roles.update",
): Promise<PrivilegeDecision> {
  const actorPermissions =
    await getUserPermissions(context);

  if (!actorPermissions.has(operation)) {
    return {
      allowed: false,
      reason: "Insufficient role management permissions",
    };
  }

  for (const permission of requestedPermissions) {
    if (!isValidPermission(permission)) {
      return {
        allowed: false,
        reason: "Invalid permission",
      };
    }

    if (!actorPermissions.has(permission)) {
      return {
        allowed: false,
        reason: "Cannot grant permissions you do not possess",
      };
    }
  }

  return { allowed: true };
}

export async function canAssignRole(
  context: AuthorizationContext,
  roleId: string,
): Promise<PrivilegeDecision> {
  const actorPermissions =
    await getUserPermissions(context);

  if (!actorPermissions.has("roles.assign")) {
    return {
      allowed: false,
      reason: "Role assignment permission required",
    };
  }

  const role = await prisma.role.findFirst({
    where: {
      id: roleId,
      organizationId: context.organizationId,
    },
    include: {
      permissions: {
        include: {
          permission: true,
        },
      },
    },
  });

  if (!role) {
    return {
      allowed: false,
      reason: "Role not found in organization",
    };
  }

  if (role.isSystem && role.name === "Owner") {
    return {
      allowed: false,
      reason: "Owner assignment requires a dedicated process",
    };
  }

  for (const item of role.permissions) {
    const code = item.permission.code;

    if (
      !isValidPermission(code) ||
      !actorPermissions.has(code)
    ) {
      return {
        allowed: false,
        reason: "Role exceeds your effective permissions",
      };
    }
  }

  return { allowed: true };
}
