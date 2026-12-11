
import type {
  RequestHandler,
} from "express";

import {
  hasPermission,
  hasAllPermissions,
  hasAnyPermission,
  type AuthorizationContext,
} from "../modules/permissions/authorization.service.js";

import type {
  PermissionCode,
} from "../modules/permissions/permissions.catalog.js";

type AuthorizationCheck = (
  context: AuthorizationContext,
) => Promise<boolean>;

function authorize(
  check: AuthorizationCheck,
): RequestHandler {
  return async (_req, res, next): Promise<void> => {
    try {
      const userId: unknown = res.locals.userId;

      const organizationId: unknown =
        res.locals.organizationId;

      if (
        typeof userId !== "string" ||
        userId.length === 0
      ) {
        res.status(401).json({
          error: "UNAUTHENTICATED",
          message: "Authentication is required",
        });

        return;
      }

      if (
        typeof organizationId !== "string" ||
        organizationId.length === 0
      ) {
        res.status(400).json({
          error: "ORGANIZATION_REQUIRED",
          message: "Organization context is required",
        });

        return;
      }

      const context: AuthorizationContext = {
        userId,
        organizationId,
      };

      const allowed = await check(context);

      if (!allowed) {
        res.status(403).json({
          error: "FORBIDDEN",
          message: "Insufficient permissions",
        });

        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requirePermission(
  permission: PermissionCode,
): RequestHandler {
  return authorize((context) =>
    hasPermission(context, permission),
  );
}

export function requireAllPermissions(
  permissions: readonly PermissionCode[],
): RequestHandler {
  return authorize((context) =>
    hasAllPermissions(context, permissions),
  );
}

export function requireAnyPermission(
  permissions: readonly PermissionCode[],
): RequestHandler {
  return authorize((context) =>
    hasAnyPermission(context, permissions),
  );
}
