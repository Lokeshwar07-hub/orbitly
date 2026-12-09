import type { PrismaClient } from "../../generated/prisma/client.js";
import type { OrganizationMembershipContext } from "./organization.types.js";

export class OrganizationService {
  constructor(private readonly prisma: PrismaClient) {}

  async createForUser(userId: string, name: string) {
    return this.prisma.$transaction(async (transaction) => {
      const organization = await transaction.organization.create({ data: { name }, select: { id: true, name: true } });
      const membership = await transaction.membership.create({
        data: { userId, organizationId: organization.id, role: "ADMIN" },
        select: { id: true, role: true },
      });
      return { id: organization.id, name: organization.name, membershipId: membership.id, role: membership.role };
    });
  }

  async listForUser(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      select: {
        id: true,
        role: true,
        organization: { select: { id: true, name: true } },
      },
      orderBy: { organization: { name: "asc" } },
    });

    return memberships.map(({ id, role, organization }) => ({
      id: organization.id,
      name: organization.name,
      membershipId: id,
      role,
    }));
  }

  async findMembership(userId: string, organizationId: string) {
    return this.prisma.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId } },
      select: {
        id: true,
        userId: true,
        organizationId: true,
        role: true,
        organization: { select: { id: true, name: true } },
      },
    });
  }

  organizationForMembership(membership: OrganizationMembershipContext) {
    return {
      id: membership.organization.id,
      name: membership.organization.name,
      membershipId: membership.id,
      role: membership.role,
    };
  }
}
