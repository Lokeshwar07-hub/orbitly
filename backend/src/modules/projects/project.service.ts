import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import type { OrganizationMembershipContext } from "../organizations/organization.types.js";
import type { CreateProjectInput, UpdateProjectInput } from "./project.schemas.js";

const projectFields = {
  id: true,
  name: true,
  description: true,
  status: true,
  startDate: true,
  dueDate: true,
  organizationId: true,
  createdAt: true,
  updatedAt: true,
} as const;

const canCreateProject = (role: OrganizationMembershipContext["role"]) =>
  role === "ADMIN" || role === "TEAM_LEAD";

const canUpdateProject = canCreateProject;

const isPrismaErrorCode = (error: unknown, code: string) =>
  typeof error === "object" && error !== null && "code" in error && error.code === code;

export class ProjectService {
  constructor(private readonly prisma: PrismaClient) {}

  async listMembersForMembership(membership: OrganizationMembershipContext, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: {
        id: projectId,
        organizationId: membership.organizationId,
        ...(membership.role === "EMPLOYEE" ? { members: { some: { membershipId: membership.id } } } : {}),
      },
      select: { id: true, createdByMembershipId: true },
    });
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");

    const members = await this.prisma.projectMember.findMany({
      where: { projectId: project.id, membership: { is: { organizationId: membership.organizationId } } },
      select: {
        id: true,
        membershipId: true,
        joinedAt: true,
        membership: { select: { id: true, role: true, user: { select: { id: true, name: true, email: true } } } },
      },
      orderBy: { joinedAt: "asc" },
    });
    return members.map((member) => ({ ...member, isProjectCreator: member.membershipId === project.createdByMembershipId }));
  }

  async createForMembership(membership: OrganizationMembershipContext, input: CreateProjectInput) {
    return this.prisma.$transaction(async (transaction) => {
      const currentMembership = await transaction.membership.findUnique({
        where: {
          userId_organizationId: {
            userId: membership.userId,
            organizationId: membership.organizationId,
          },
        },
        select: { id: true, role: true, organizationId: true },
      });

      if (!currentMembership || currentMembership.organizationId !== membership.organizationId) {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
      }
      if (!canCreateProject(currentMembership.role)) {
        throw new AppError(403, "FORBIDDEN", "You do not have permission to create projects.");
      }

      const project = await transaction.project.create({
        data: {
          name: input.name,
          description: input.description,
          startDate: input.startDate,
          dueDate: input.dueDate,
          organizationId: currentMembership.organizationId,
          createdByMembershipId: currentMembership.id,
        },
        select: projectFields,
      });

      await transaction.projectMember.create({
        data: { projectId: project.id, membershipId: currentMembership.id },
        select: { id: true },
      });

      await transaction.activity.create({ data: { action: "PROJECT_CREATED", details: { name: project.name }, organizationId: currentMembership.organizationId, actorUserId: membership.userId, actorMembershipId: currentMembership.id, projectId: project.id }, select: { id: true } });

      return project;
    });
  }

  async listForMembership(membership: OrganizationMembershipContext) {
    return this.prisma.project.findMany({
      where: {
        organizationId: membership.organizationId,
        ...(membership.role === "EMPLOYEE"
          ? { members: { some: { membershipId: membership.id } } }
          : {}),
      },
      select: projectFields,
      orderBy: { createdAt: "desc" },
    });
  }

  async findForMembership(membership: OrganizationMembershipContext, projectId: string) {
    return this.prisma.project.findFirst({
      where: {
        id: projectId,
        organizationId: membership.organizationId,
        ...(membership.role === "EMPLOYEE"
          ? { members: { some: { membershipId: membership.id } } }
          : {}),
      },
      select: projectFields,
    });
  }

  async updateForMembership(
    membership: OrganizationMembershipContext,
    projectId: string,
    input: UpdateProjectInput,
  ) {
    const projectWhere = { id: projectId, organizationId: membership.organizationId };
    const accessWhere = {
      ...projectWhere,
      ...(membership.role === "EMPLOYEE"
        ? { members: { some: { membershipId: membership.id } } }
        : {}),
    };
    const existing = await this.prisma.project.findFirst({
      where: accessWhere,
      select: { id: true, status: true, startDate: true, dueDate: true },
    });
    if (!existing) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    if (!canUpdateProject(membership.role)) {
      throw new AppError(403, "FORBIDDEN", "You do not have permission to update projects.");
    }
    if (existing.status === "ARCHIVED") {
      throw new AppError(409, "PROJECT_ARCHIVED", "Archived projects cannot be updated.");
    }
    const nextStartDate = input.startDate === undefined ? existing.startDate : input.startDate;
    const nextDueDate = input.dueDate === undefined ? existing.dueDate : input.dueDate;
    if (nextStartDate && nextDueDate && nextStartDate > nextDueDate) {
      throw new AppError(400, "VALIDATION_ERROR", "Start date must be on or before the due date.");
    }

    const updatedProject = await this.prisma.$transaction(async (transaction) => {
    const update = await transaction.project.updateMany({ where: { ...projectWhere, status: { not: "ARCHIVED" } }, data: input });

    if (update.count === 0) {
      const current = await transaction.project.findFirst({
        where: accessWhere,
        select: { id: true, status: true },
      });
      if (!current) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
      if (current.status === "ARCHIVED") {
        throw new AppError(409, "PROJECT_ARCHIVED", "Archived projects cannot be updated.");
      }
      throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    }

    const project = await transaction.project.findFirst({
      where: projectWhere,
      select: projectFields,
    });
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    await transaction.activity.create({ data: { action: "PROJECT_UPDATED", details: { fields: Object.keys(input) }, organizationId: membership.organizationId, actorUserId: membership.userId, actorMembershipId: membership.id, projectId }, select: { id: true } });
    return project;
    });
    return updatedProject;
  }

  async archiveForMembership(membership: OrganizationMembershipContext, projectId: string) {
    return this.transitionStatus(membership, projectId, "ACTIVE", "ARCHIVED");
  }

  async restoreForMembership(membership: OrganizationMembershipContext, projectId: string) {
    return this.transitionStatus(membership, projectId, "ARCHIVED", "ACTIVE");
  }

  async addMemberForMembership(
    membership: OrganizationMembershipContext,
    projectId: string,
    targetMembershipId: string,
  ) {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const project = await transaction.project.findFirst({
          where: { id: projectId, organizationId: membership.organizationId },
          select: { id: true, status: true },
        });
        if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
        if (!canUpdateProject(membership.role)) {
          throw new AppError(403, "FORBIDDEN", "You do not have permission to manage project members.");
        }
        if (project.status !== "ACTIVE") {
          throw new AppError(409, "PROJECT_NOT_ACTIVE", "Project membership can only change in active projects.");
        }

        const targetMembership = await transaction.membership.findFirst({
          where: { id: targetMembershipId, organizationId: membership.organizationId },
          select: { id: true },
        });
        if (!targetMembership) {
          throw new AppError(404, "ORGANIZATION_MEMBERSHIP_NOT_FOUND", "Organization membership not found.");
        }

        const projectMember = await transaction.projectMember.create({
          data: { projectId: project.id, membershipId: targetMembership.id },
          select: { id: true, membershipId: true, joinedAt: true },
        });
        await transaction.activity.create({ data: { action: "PROJECT_MEMBER_ADDED", details: {}, organizationId: membership.organizationId, actorUserId: membership.userId, actorMembershipId: membership.id, projectId: project.id }, select: { id: true } });
        return projectMember;
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (isPrismaErrorCode(error, "P2002")) {
        throw new AppError(409, "PROJECT_MEMBER_EXISTS", "This organization member is already on the project.");
      }
      if (isPrismaErrorCode(error, "P2034")) {
        throw new AppError(409, "PROJECT_MEMBERSHIP_CONFLICT", "Project membership changed before this operation could complete.");
      }
      throw error;
    }
  }

  async removeMemberForMembership(
    membership: OrganizationMembershipContext,
    projectId: string,
    targetMembershipId: string,
  ) {
    try {
      return await this.prisma.$transaction(async (transaction) => {
      const project = await transaction.project.findFirst({
        where: { id: projectId, organizationId: membership.organizationId },
        select: { id: true, status: true, createdByMembershipId: true },
      });
      if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
      if (!canUpdateProject(membership.role)) {
        throw new AppError(403, "FORBIDDEN", "You do not have permission to manage project members.");
      }
      if (project.status !== "ACTIVE") {
        throw new AppError(409, "PROJECT_NOT_ACTIVE", "Project membership can only change in active projects.");
      }

      const targetMembership = await transaction.membership.findFirst({
        where: { id: targetMembershipId, organizationId: membership.organizationId },
        select: { id: true },
      });
      if (!targetMembership) {
        throw new AppError(404, "PROJECT_MEMBER_NOT_FOUND", "Project member not found.");
      }
      if (project.createdByMembershipId === targetMembership.id) {
        throw new AppError(409, "PROJECT_CREATOR_CANNOT_BE_REMOVED", "The project creator cannot be removed from the project.");
      }

      const projectMember = await transaction.projectMember.findFirst({
        where: {
          projectId: project.id,
          membershipId: targetMembership.id,
          membership: { is: { organizationId: membership.organizationId } },
        },
        select: { id: true },
      });
      if (!projectMember) throw new AppError(404, "PROJECT_MEMBER_NOT_FOUND", "Project member not found.");

      const activeAssignments = await transaction.taskAssignment.count({
        where: {
          projectMemberId: projectMember.id,
          task: { is: { projectId: project.id, status: { not: "DONE" } } },
        },
      });
      if (activeAssignments > 0) {
        throw new AppError(409, "PROJECT_MEMBER_HAS_ACTIVE_TASK_ASSIGNMENTS", "Resolve or remove this member’s active task assignments before removing them from the project.");
      }

      // TaskAssignment is a current assignment link, not an immutable activity record.
      // Remove resolved links explicitly so ProjectMember deletion does not silently cascade them.
      await transaction.taskAssignment.deleteMany({
        where: {
          projectMemberId: projectMember.id,
          task: { is: { projectId: project.id, status: "DONE" } },
        },
      });

      const deleted = await transaction.projectMember.deleteMany({
        where: { projectId: project.id, membershipId: targetMembership.id },
      });
      if (deleted.count === 0) {
        throw new AppError(404, "PROJECT_MEMBER_NOT_FOUND", "Project member not found.");
      }

      await transaction.activity.create({ data: { action: "PROJECT_MEMBER_REMOVED", details: {}, organizationId: membership.organizationId, actorUserId: membership.userId, actorMembershipId: membership.id, projectId: project.id }, select: { id: true } });

      return { membershipId: targetMembership.id };
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (isPrismaErrorCode(error, "P2034")) {
        throw new AppError(409, "PROJECT_MEMBERSHIP_CONFLICT", "Project membership or task assignments changed before this operation could complete.");
      }
      throw error;
    }
  }

  private async transitionStatus(
    membership: OrganizationMembershipContext,
    projectId: string,
    expectedStatus: "ACTIVE" | "ARCHIVED",
    nextStatus: "ACTIVE" | "ARCHIVED",
  ) {
    const projectWhere = { id: projectId, organizationId: membership.organizationId };
    const accessWhere = {
      ...projectWhere,
      ...(membership.role === "EMPLOYEE"
        ? { members: { some: { membershipId: membership.id } } }
        : {}),
    };
    const existing = await this.prisma.project.findFirst({
      where: accessWhere,
      select: { id: true, status: true },
    });
    if (!existing) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    if (!canUpdateProject(membership.role)) {
      throw new AppError(403, "FORBIDDEN", "You do not have permission to change project status.");
    }
    if (existing.status !== expectedStatus) {
      throw new AppError(409, "PROJECT_STATUS_CONFLICT", `Project must be ${expectedStatus.toLowerCase()} before this operation.`);
    }

    return this.prisma.$transaction(async (transaction) => {
    const update = await transaction.project.updateMany({
      where: { ...projectWhere, status: expectedStatus },
      data: { status: nextStatus },
    });

    if (update.count === 0) {
      const current = await transaction.project.findFirst({
        where: accessWhere,
        select: { id: true },
      });
      if (!current) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
      throw new AppError(409, "PROJECT_STATUS_CONFLICT", "Project status changed before this operation could complete.");
    }

    const project = await transaction.project.findFirst({
      where: projectWhere,
      select: projectFields,
    });
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    await transaction.activity.create({ data: { action: nextStatus === "ARCHIVED" ? "PROJECT_ARCHIVED" : "PROJECT_RESTORED", details: {}, organizationId: membership.organizationId, actorUserId: membership.userId, actorMembershipId: membership.id, projectId }, select: { id: true } });
    return project;
    });
  }
}
