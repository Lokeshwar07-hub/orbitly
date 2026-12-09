import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import type { OrganizationMembershipContext } from "../organizations/organization.types.js";
import type { createDepartmentSchema } from "./department.schemas.js";
import type { z } from "zod";

type DepartmentInput = z.infer<typeof createDepartmentSchema>;
const departmentFields = { id: true, name: true, organizationId: true, createdAt: true, updatedAt: true } as const;
const prismaCode = (error: unknown, code: string) => typeof error === "object" && error !== null && "code" in error && error.code === code;

export class DepartmentService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(membership: OrganizationMembershipContext) {
    const departments = await this.prisma.department.findMany({
      where: { organizationId: membership.organizationId },
      select: { ...departmentFields, _count: { select: { memberships: true } } },
      orderBy: { name: "asc" },
    });
    return departments.map(({ _count, ...department }) => ({ ...department, memberCount: _count.memberships }));
  }

  async get(membership: OrganizationMembershipContext, departmentId: string) {
    return this.prisma.department.findFirst({
      where: { id: departmentId, organizationId: membership.organizationId },
      select: {
        ...departmentFields,
        memberships: {
          where: { organizationId: membership.organizationId },
          select: { id: true, role: true, user: { select: { id: true, name: true, email: true } } },
          orderBy: { user: { name: "asc" } },
        },
      },
    });
  }

  async create(membership: OrganizationMembershipContext, input: DepartmentInput) {
    this.requireAdmin(membership);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const actor = await tx.membership.findUnique({
          where: { userId_organizationId: { userId: membership.userId, organizationId: membership.organizationId } },
          select: { id: true, role: true },
        });
        if (!actor || actor.role !== "ADMIN") throw new AppError(403, "FORBIDDEN", "Only organization admins can manage departments.");
        const department = await tx.department.create({ data: { name: input.name, organizationId: membership.organizationId }, select: departmentFields });
        await tx.activity.create({
          data: { action: "DEPARTMENT_CREATED", details: { name: department.name }, organizationId: membership.organizationId, actorUserId: membership.userId, actorMembershipId: actor.id },
          select: { id: true },
        });
        return department;
      });
    } catch (error) {
      if (prismaCode(error, "P2002")) throw new AppError(409, "DEPARTMENT_NAME_EXISTS", "A department with this name already exists.");
      throw error;
    }
  }

  async update(membership: OrganizationMembershipContext, departmentId: string, input: DepartmentInput) {
    this.requireAdmin(membership);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const actor = await tx.membership.findUnique({
          where: { userId_organizationId: { userId: membership.userId, organizationId: membership.organizationId } },
          select: { id: true, role: true },
        });
        if (!actor || actor.role !== "ADMIN") throw new AppError(403, "FORBIDDEN", "Only organization admins can manage departments.");
        const current = await tx.department.findFirst({ where: { id: departmentId, organizationId: membership.organizationId }, select: { id: true } });
        if (!current) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department not found.");
        const department = await tx.department.update({ where: { id: current.id }, data: { name: input.name }, select: departmentFields });
        await tx.activity.create({
          data: { action: "DEPARTMENT_UPDATED", details: { fields: ["name"] }, organizationId: membership.organizationId, actorUserId: membership.userId, actorMembershipId: actor.id },
          select: { id: true },
        });
        return department;
      });
    } catch (error) {
      if (prismaCode(error, "P2002")) throw new AppError(409, "DEPARTMENT_NAME_EXISTS", "A department with this name already exists.");
      throw error;
    }
  }

  async remove(membership: OrganizationMembershipContext, departmentId: string) {
    this.requireAdmin(membership);
    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.membership.findUnique({
        where: { userId_organizationId: { userId: membership.userId, organizationId: membership.organizationId } },
        select: { id: true, role: true },
      });
      if (!actor || actor.role !== "ADMIN") throw new AppError(403, "FORBIDDEN", "Only organization admins can manage departments.");
      const department = await tx.department.findFirst({ where: { id: departmentId, organizationId: membership.organizationId }, select: { id: true, name: true } });
      if (!department) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department not found.");
      await tx.department.delete({ where: { id: department.id } });
      await tx.activity.create({
        data: { action: "DEPARTMENT_DELETED", details: { name: department.name }, organizationId: membership.organizationId, actorUserId: membership.userId, actorMembershipId: actor.id },
        select: { id: true },
      });
      return { id: department.id };
    });
  }

  async addMember(membership: OrganizationMembershipContext, departmentId: string, membershipId: string) {
    this.requireAdmin(membership);
    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.membership.findUnique({
        where: { userId_organizationId: { userId: membership.userId, organizationId: membership.organizationId } },
        select: { id: true, role: true },
      });
      if (!actor || actor.role !== "ADMIN") throw new AppError(403, "FORBIDDEN", "Only organization admins can manage departments.");
      const department = await tx.department.findFirst({ where: { id: departmentId, organizationId: membership.organizationId }, select: { id: true, name: true } });
      if (!department) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department not found.");
      const target = await tx.membership.findFirst({ where: { id: membershipId, organizationId: membership.organizationId }, select: { id: true, departmentId: true } });
      if (!target) throw new AppError(404, "ORGANIZATION_MEMBERSHIP_NOT_FOUND", "Organization member not found.");
      if (target.departmentId === department.id) throw new AppError(409, "DEPARTMENT_MEMBER_EXISTS", "This member is already in the department.");
      if (target.departmentId) throw new AppError(409, "MEMBER_ALREADY_IN_DEPARTMENT", "Remove this member from their current department first.");
      await tx.membership.update({ where: { id: target.id }, data: { departmentId: department.id } });
      await tx.activity.create({
        data: { action: "DEPARTMENT_MEMBER_ADDED", details: { departmentName: department.name }, organizationId: membership.organizationId, actorUserId: membership.userId, actorMembershipId: actor.id },
        select: { id: true },
      });
      return { membershipId: target.id, departmentId: department.id };
    });
  }

  async removeMember(membership: OrganizationMembershipContext, departmentId: string, membershipId: string) {
    this.requireAdmin(membership);
    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.membership.findUnique({
        where: { userId_organizationId: { userId: membership.userId, organizationId: membership.organizationId } },
        select: { id: true, role: true },
      });
      if (!actor || actor.role !== "ADMIN") throw new AppError(403, "FORBIDDEN", "Only organization admins can manage departments.");
      const department = await tx.department.findFirst({ where: { id: departmentId, organizationId: membership.organizationId }, select: { id: true, name: true } });
      if (!department) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department not found.");
      const removed = await tx.membership.updateMany({ where: { id: membershipId, organizationId: membership.organizationId, departmentId: department.id }, data: { departmentId: null } });
      if (removed.count !== 1) throw new AppError(404, "DEPARTMENT_MEMBER_NOT_FOUND", "Department member not found.");
      await tx.activity.create({
        data: { action: "DEPARTMENT_MEMBER_REMOVED", details: { departmentName: department.name }, organizationId: membership.organizationId, actorUserId: membership.userId, actorMembershipId: actor.id },
        select: { id: true },
      });
      return { membershipId, departmentId: department.id };
    });
  }

  private requireAdmin(membership: OrganizationMembershipContext) {
    if (membership.role !== "ADMIN") throw new AppError(403, "FORBIDDEN", "Only organization admins can manage departments.");
  }
}
