
import {
  PERMISSIONS,
  type PermissionCode,
} from "./permissions.catalog.js";

export interface RoleDefinition {
  name: string;
  description: string;
  isSystem: boolean;
  permissions: readonly PermissionCode[];
}

const ALL_PERMISSIONS = PERMISSIONS.map(
  (permission) => permission.code,
);

export const DEFAULT_ROLES: readonly RoleDefinition[] = [
  {
    name: "Owner",
    description: "Organization owner",
    isSystem: true,
    permissions: ALL_PERMISSIONS,
  },
  {
    name: "Administrator",
    description: "Organization administration",
    isSystem: true,
    permissions: ALL_PERMISSIONS.filter(
      (code) =>
        !code.startsWith("roles.") &&
        code !== "users.remove" &&
        code !== "organizations.update",
    ),
  },
  {
    name: "Manager",
    description: "Business operations management",
    isSystem: true,
    permissions: [
      "dashboard.read",
      "users.read",
      "customers.read",
      "customers.create",
      "customers.update",
      "inventory.read",
      "sales.read",
      "sales.create",
      "sales.update",
      "employees.read",
      "suppliers.read",
      "reports.read",
      "reports.create",
      "reports.export",
      "notifications.read",
      "intelligence.read",
    ],
  },
  {
    name: "Accountant",
    description: "Financial operations",
    isSystem: true,
    permissions: [
      "dashboard.read",
      "finance.read",
      "finance.create",
      "finance.update",
      "finance.export",
      "sales.read",
      "suppliers.read",
      "reports.read",
      "reports.create",
      "reports.export",
      "notifications.read",
    ],
  },
  {
    name: "Salesperson",
    description: "Sales and customer management",
    isSystem: true,
    permissions: [
      "dashboard.read",
      "customers.read",
      "customers.create",
      "customers.update",
      "sales.read",
      "sales.create",
      "sales.update",
      "inventory.read",
      "notifications.read",
    ],
  },
  {
    name: "Inventory Manager",
    description: "Inventory and stock management",
    isSystem: true,
    permissions: [
      "dashboard.read",
      "inventory.read",
      "inventory.create",
      "inventory.update",
      "inventory.adjust",
      "inventory.export",
      "suppliers.read",
      "suppliers.create",
      "suppliers.update",
      "notifications.read",
    ],
  },
  {
    name: "Employee",
    description: "Basic employee access",
    isSystem: true,
    permissions: [
      "notifications.read",
    ],
  },
];
