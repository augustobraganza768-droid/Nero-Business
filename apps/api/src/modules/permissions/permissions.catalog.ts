
export const PERMISSION_CATALOG = {
  dashboard: [
    "read",
  ],

  organizations: [
    "read",
    "update",
  ],

  users: [
    "read",
    "invite",
    "update",
    "suspend",
    "remove",
  ],

  roles: [
    "read",
    "create",
    "update",
    "delete",
    "assign",
  ],

  customers: [
    "read",
    "create",
    "update",
    "delete",
    "export",
  ],

  inventory: [
    "read",
    "create",
    "update",
    "delete",
    "adjust",
    "export",
  ],

  sales: [
    "read",
    "create",
    "update",
    "cancel",
    "refund",
    "export",
  ],

  finance: [
    "read",
    "create",
    "update",
    "approve",
    "reverse",
    "export",
  ],

  employees: [
    "read",
    "create",
    "update",
    "deactivate",
    "export",
  ],

  suppliers: [
    "read",
    "create",
    "update",
    "delete",
    "export",
  ],

  reports: [
    "read",
    "create",
    "export",
  ],

  notifications: [
    "read",
    "manage",
  ],

  audit: [
    "read",
    "export",
  ],

  intelligence: [
    "read",
    "analyze",
    "predict",
    "assistant",
  ],

  settings: [
    "read",
    "update",
  ],
} as const;

export type PermissionModule =
  keyof typeof PERMISSION_CATALOG;

export type PermissionCode = {
  [Module in PermissionModule]:
    `${Module}.${(typeof PERMISSION_CATALOG)[Module][number]}`;
}[PermissionModule];

export interface PermissionDefinition {
  code: PermissionCode;
  module: PermissionModule;
  action: string;
  description: string;
}

export const PERMISSIONS: PermissionDefinition[] =
  Object.entries(PERMISSION_CATALOG).flatMap(
    ([module, actions]) =>
      actions.map((action) => ({
        code: `${module}.${action}` as PermissionCode,
        module: module as PermissionModule,
        action,
        description: `${action} access to ${module}`,
      })),
  );

export const PERMISSION_CODES: ReadonlySet<PermissionCode> =
  new Set(PERMISSIONS.map((permission) => permission.code));

export function isValidPermission(
  code: string,
): code is PermissionCode {
  return PERMISSION_CODES.has(code as PermissionCode);
}
