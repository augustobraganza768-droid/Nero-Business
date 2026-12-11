
import { prisma } from "../../config/database.js";

import {
  initializeOrganizationRoles,
} from "../permissions/roles.service.js";

export interface CreateOrganizationInput {
  name: string;
  slug: string;
  description?: string;
  ownerId: string;
}

export async function createOrganization(
  input: CreateOrganizationInput,
) {
  return prisma.$transaction(async (tx) => {
    const owner = await tx.user.findUnique({
      where: {
        id: input.ownerId,
      },
    });

    if (!owner || !owner.isActive) {
      throw new Error("Invalid organization owner");
    }

    const organization = await tx.organization.create({
      data: {
        name: input.name,
        slug: input.slug,
        description: input.description,
        status: "ACTIVE",
      },
    });

    await initializeOrganizationRoles(
      tx,
      organization.id,
    );

    const ownerRole = await tx.role.findUnique({
      where: {
        organizationId_name: {
          organizationId: organization.id,
          name: "Owner",
        },
      },
    });

    if (!ownerRole) {
      throw new Error("Owner role not found");
    }

    const membership = await tx.membership.create({
      data: {
        organizationId: organization.id,
        userId: owner.id,
        status: "ACTIVE",
      },
    });

    await tx.membershipRole.create({
      data: {
        organizationId: organization.id,
        membershipId: membership.id,
        roleId: ownerRole.id,
      },
    });

    return {
      organization,
      membership,
      ownerRole,
    };
  });
}
